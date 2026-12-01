import hashlib
import ipaddress
import logging
import re
import socket
from datetime import datetime, timezone
from urllib.parse import urljoin, urlparse

import requests
from app.agents.retriever import retriever_agent
from app.api.v1.endpoints.auth import get_current_user
from app.db.database import get_db
from app.db.models import User
from app.db.pinecone import vector_store
from bs4 import BeautifulSoup
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from pymongo.database import Database

logger = logging.getLogger("nexus.scrape")
router = APIRouter()

_BLOCKED_HOST_SUFFIXES = (".local", ".internal", ".localhost", ".lan", ".corp", ".arpa")
_MAX_REDIRECTS = 5


def _require_admin(current_user: User) -> None:
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Admin authorization required.")


def _assert_public_ip(ip_str: str) -> None:
    ip_obj = ipaddress.ip_address(ip_str)
    if (
        ip_obj.is_private
        or ip_obj.is_loopback
        or ip_obj.is_link_local
        or ip_obj.is_reserved
        or ip_obj.is_multicast
        or ip_obj.is_unspecified
    ):
        raise HTTPException(
            status_code=400, detail="Target IP resolves to a private or restricted network."
        )


def validate_safe_url(url: str) -> None:
    """Prevents SSRF attacks against internal IPv4/IPv6 networks and metadata services."""
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https"):
        raise HTTPException(status_code=400, detail="Only HTTP and HTTPS URLs are allowed.")
    if parsed.username or parsed.password:
        raise HTTPException(status_code=400, detail="Embedded URL credentials are not permitted.")
    if parsed.port not in (None, 80, 443):
        raise HTTPException(status_code=400, detail="Only standard HTTP/HTTPS ports are allowed.")

    hostname = (parsed.hostname or "").strip().lower().rstrip(".")
    if not hostname:
        raise HTTPException(status_code=400, detail="Invalid target URL host.")
    if hostname in ("localhost", "127.0.0.1", "0.0.0.0", "::1", "169.254.169.254"):
        raise HTTPException(status_code=400, detail="Access to local or metadata services is blocked.")
    if any(hostname.endswith(suffix) for suffix in _BLOCKED_HOST_SUFFIXES):
        raise HTTPException(status_code=400, detail="Access to internal hostnames is blocked.")

    try:
        addr_info = socket.getaddrinfo(hostname, None)
    except socket.gaierror:
        raise HTTPException(status_code=400, detail="Failed to resolve target host.")

    if not addr_info:
        raise HTTPException(status_code=400, detail="Failed to resolve target host.")

    for entry in addr_info:
        sockaddr = entry[4]
        if sockaddr:
            _assert_public_ip(sockaddr[0])


def _safe_get(url: str, headers: dict, timeout: int = 20) -> requests.Response:
    """Performs an SSRF-safe HTTP GET validating every redirect hop without disabling TLS."""
    current_url = url
    for _ in range(_MAX_REDIRECTS + 1):
        validate_safe_url(current_url)
        response = requests.get(
            current_url,
            headers=headers,
            timeout=timeout,
            allow_redirects=False,
            verify=True,
        )
        if 300 <= response.status_code < 400 and response.headers.get("location"):
            current_url = urljoin(current_url, response.headers["location"])
            continue
        return response
    raise HTTPException(status_code=400, detail="Too many redirects from target website.")


class ScrapeRequest(BaseModel):
    url: str


class BulkScrapeRequest(BaseModel):
    urls: list[str]


@router.post("/scrape")
async def scrape_website(
    request: ScrapeRequest,
    db: Database = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user)

    target_url = request.url.strip()
    if not target_url.startswith(("http://", "https://")):
        target_url = "https://" + target_url

    validate_safe_url(target_url)
    try:
        chunks_count = _perform_scrape(target_url, uploaded_by=current_user.id)
        db["documents"].update_one(
            {"source": target_url},
            {
                "$set": {
                    "source": target_url,
                    "type": "web",
                    "chunks": chunks_count,
                    "uploaded_by": current_user.id,
                    "updated_at": datetime.now(timezone.utc),
                }
            },
            upsert=True,
        )
        return {"status": "success", "url": target_url, "chunks": chunks_count}
    except HTTPException:
        raise
    except Exception:
        logger.exception("[Scrape] Failed to scrape URL")
        raise HTTPException(status_code=500, detail="Failed to scrape target website.")


@router.post("/bulk-scrape")
async def bulk_scrape_websites(
    request: BulkScrapeRequest,
    db: Database = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Handles multiple URLs in a single request (Admin only)."""
    _require_admin(current_user)

    results = []
    for raw_url in request.urls:
        url = raw_url.strip()
        if not url.startswith(("http://", "https://")):
            url = "https://" + url
        try:
            validate_safe_url(url)
            chunks = _perform_scrape(url, uploaded_by=current_user.id)
            db["documents"].update_one(
                {"source": url},
                {
                    "$set": {
                        "source": url,
                        "type": "web",
                        "chunks": chunks,
                        "uploaded_by": current_user.id,
                        "updated_at": datetime.now(timezone.utc),
                    }
                },
                upsert=True,
            )
            results.append({"url": url, "status": "processed", "chunks": chunks})
        except HTTPException as exc:
            results.append({"url": url, "status": "error", "detail": exc.detail})
        except Exception:
            logger.exception("[Scrape] Bulk scrape failure")
            results.append({"url": url, "status": "error", "detail": "Scrape failed."})
    return {"results": results}


def _perform_scrape(url: str, uploaded_by: str = ""):
    headers = {
        "User-Agent": (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
            "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
        ),
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
    }

    try:
        response = _safe_get(url, headers=headers, timeout=20)
    except HTTPException:
        raise
    except requests.exceptions.SSLError:
        raise HTTPException(
            status_code=400, detail="Target website failed TLS certificate verification."
        )
    except requests.exceptions.RequestException:
        raise HTTPException(
            status_code=400, detail="Failed to connect to target website."
        )

    if response.status_code >= 400:
        raise HTTPException(
            status_code=400,
            detail=f"Website returned HTTP {response.status_code}. Please verify the URL.",
        )

    soup = BeautifulSoup(response.content, "html.parser")
    meta_parts = []
    for meta in soup.find_all("meta"):
        name = (meta.get("name") or meta.get("property") or "").lower()
        if name in ("description", "og:title", "og:description") and meta.get("content"):
            meta_parts.append(meta.get("content").strip())

    for tag in soup(["script", "style", "nav", "footer", "header", "noscript", "svg", "iframe"]):
        tag.decompose()

    text = soup.get_text(separator=" ", strip=True)
    if not text.strip():
        soup = BeautifulSoup(response.content, "html.parser")
        for tag in soup(["script", "style"]):
            tag.decompose()
        text = soup.get_text(separator=" ", strip=True)

    # SPA fallback for public validated URLs without sensitive query parameters
    body_tag = soup.body
    body_text = body_tag.get_text(separator=" ", strip=True) if body_tag else ""
    parsed_for_fallback = urlparse(url)
    has_sensitive_query = any(
        tok in parsed_for_fallback.query.lower()
        for tok in ("token=", "key=", "secret=", "password=", "auth=", "signature=")
    )
    if len(body_text) < 200 and not has_sensitive_query:
        try:
            validate_safe_url(url)
            jina_resp = requests.get(
                f"https://r.jina.ai/{url}",
                headers={"Accept": "text/plain", "User-Agent": headers["User-Agent"]},
                timeout=25,
                verify=True,
            )
            if jina_resp.status_code == 200 and len(jina_resp.text.strip()) > len(text):
                rendered = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", r"\1 (\2)", jina_resp.text)
                rendered = re.sub(r"!\[[^\]]*\]\([^)]+\)", "", rendered)
                text = rendered
        except Exception as jina_err:
            logger.warning("[Scrape] SPA fallback reader failed: %s", type(jina_err).__name__)

    if meta_parts and len(text) < 500:
        text = " ".join(meta_parts) + "\n" + text

    text = re.sub(r"\s+", " ", text).strip()
    if not text:
        raise HTTPException(status_code=400, detail="Webpage contains no readable text content.")

    chunk_size = 800
    overlap = 150
    chunks = []
    start = 0
    while start < len(text):
        chunks.append(text[start:start + chunk_size])
        start += chunk_size - overlap
        if len(text) - overlap <= start < len(text):
            chunks.append(text[start:])
            break

    vectors = []
    for i, chunk in enumerate(chunks):
        unique_id = hashlib.md5(f"{url}_{i}".encode()).hexdigest()
        vec = retriever_agent._get_embeddings(chunk)
        metadata = {"text": chunk, "source": url}
        if uploaded_by:
            metadata["uploaded_by"] = uploaded_by
        vectors.append({"id": f"web_{unique_id}", "values": vec, "metadata": metadata})

    if vectors:
        try:
            vector_store.index.delete(filter={"source": {"$eq": url}})
        except Exception:
            pass
        vector_store.index.upsert(vectors=vectors)
    return len(chunks)
