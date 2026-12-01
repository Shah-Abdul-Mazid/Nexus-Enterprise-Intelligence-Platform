from datetime import datetime, timezone
import ipaddress
import socket
from urllib.parse import urlparse
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from pymongo.database import Database
from app.agents.retriever import retriever_agent
from app.db.database import get_db
from app.db.pinecone import vector_store
import requests
from bs4 import BeautifulSoup
from app.api.v1.endpoints.auth import get_current_user
from app.db.models import User

router = APIRouter()

def validate_safe_url(url: str):
    """Prevents SSRF attacks against internal network and cloud metadata services."""
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https"):
        raise HTTPException(status_code=400, detail="Only HTTP and HTTPS URLs are allowed.")
    hostname = parsed.hostname
    if not hostname:
        raise HTTPException(status_code=400, detail="Invalid target URL host.")
    if hostname.lower() in ("localhost", "127.0.0.1", "0.0.0.0", "169.254.169.254"):
        raise HTTPException(status_code=400, detail="Access to local or metadata services is blocked.")
    try:
        ip = socket.gethostbyname(hostname)
        ip_obj = ipaddress.ip_address(ip)
        if ip_obj.is_private or ip_obj.is_loopback or ip_obj.is_link_local:
            raise HTTPException(status_code=400, detail="Target IP resolves to a private or restricted network.")
    except socket.gaierror:
        raise HTTPException(status_code=400, detail="Failed to resolve host.")

class ScrapeRequest(BaseModel):
    url: str

class BulkScrapeRequest(BaseModel):
    urls: list[str]

@router.post("/scrape")
async def scrape_website(
    request: ScrapeRequest,
    db: Database = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    target_url = request.url.strip()
    if not target_url.startswith(("http://", "https://")):
        target_url = "https://" + target_url

    validate_safe_url(target_url)
    try:
        chunks_count = _perform_scrape(target_url)
        db["documents"].update_one(
            {"source": target_url},
            {
                "$set": {
                    "source": target_url,
                    "type": "web",
                    "chunks": chunks_count,
                    "uploaded_by": current_user.email,
                    "updated_at": datetime.now(timezone.utc),
                }
            },
            upsert=True,
        )
        return {"status": "success", "url": target_url, "chunks": chunks_count}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/bulk-scrape")
async def bulk_scrape_websites(
    request: BulkScrapeRequest,
    current_user: User = Depends(get_current_user)
):
    """Handles multiple URLs in a single request (Batch Logic)"""
    results = []
    for raw_url in request.urls:
        url = raw_url.strip()
        if not url.startswith(("http://", "https://")):
            url = "https://" + url
        try:
            validate_safe_url(url)
            chunks = _perform_scrape(url)
            results.append({"url": url, "status": "processed", "chunks": chunks})
        except Exception as e:
            results.append({"url": url, "status": "error", "detail": str(e)})
    return {"results": results}

def _perform_scrape(url: str):
    import hashlib
    import re
    import urllib3
    print(f"Scraping {url}...")
    headers = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
    }

    try:
        response = requests.get(url, headers=headers, timeout=20)
    except requests.exceptions.SSLError:
        # Fallback for sites with missing intermediate SSL certificates
        urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)
        response = requests.get(url, headers=headers, timeout=20, verify=False)
    except requests.exceptions.RequestException as e:
        raise HTTPException(status_code=400, detail=f"Failed to connect to website: {str(e)}")

    if response.status_code >= 400:
        raise HTTPException(
            status_code=400,
            detail=f"Website returned HTTP {response.status_code} ({response.reason}). Please verify the URL."
        )

    soup = BeautifulSoup(response.content, 'html.parser')
    meta_parts = []
    for meta in soup.find_all("meta"):
        name = (meta.get("name") or meta.get("property") or "").lower()
        if name in ("description", "og:title", "og:description") and meta.get("content"):
            meta_parts.append(meta.get("content").strip())

    for tag in soup(["script", "style", "nav", "footer", "header", "noscript", "svg", "iframe"]):
        tag.decompose()

    text = soup.get_text(separator=' ', strip=True)
    if not text.strip():
        # Fallback if aggressive decomposition removed everything
        soup = BeautifulSoup(response.content, 'html.parser')
        for tag in soup(["script", "style"]):
            tag.decompose()
        text = soup.get_text(separator=' ', strip=True)

    # Check body text length (excluding <title>) to detect client-rendered SPAs (React/Vite/Next)
    body_tag = soup.body
    body_text = body_tag.get_text(separator=' ', strip=True) if body_tag else ""
    if len(body_text) < 200:
        try:
            jina_resp = requests.get(
                f"https://r.jina.ai/{url}",
                headers={"Accept": "text/plain", "User-Agent": headers["User-Agent"]},
                timeout=25,
            )
            if jina_resp.status_code == 200 and len(jina_resp.text.strip()) > len(text):
                # Convert markdown links [label](url) -> label (url) so URLs/emails/phones stay readable
                rendered = re.sub(r'\[([^\]]+)\]\(([^)]+)\)', r'\1 (\2)', jina_resp.text)
                rendered = re.sub(r'!\[[^\]]*\]\([^)]+\)', '', rendered)
                text = rendered
        except Exception as jina_err:
            print(f"SPA fallback reader failed for {url}: {jina_err}")

    if meta_parts and len(text) < 500:
        text = " ".join(meta_parts) + "\n" + text

    text = re.sub(r'\s+', ' ', text).strip()
    if not text:
        raise HTTPException(status_code=400, detail="Webpage contains no readable text content.")

    chunk_size = 800
    overlap = 150
    chunks = []
    start = 0
    while start < len(text):
        chunks.append(text[start:start + chunk_size])
        start += (chunk_size - overlap)
        if start >= len(text) - overlap and start < len(text):
            chunks.append(text[start:])
            break

    vectors = []
    for i, chunk in enumerate(chunks):
        unique_id = hashlib.md5(f"{url}_{i}".encode()).hexdigest()
        vec = retriever_agent._get_embeddings(chunk)
        vectors.append({
            "id": f"web_{unique_id}",
            "values": vec,
            "metadata": {"text": chunk, "source": url}
        })

    if vectors:
        try:
            vector_store.index.delete(filter={"source": {"$eq": url}})
        except Exception:
            pass
        vector_store.index.upsert(vectors=vectors)
    return len(chunks)
