# Nexus Enterprise Intelligence Platform — Change Log

Chronological record of all changes implemented, verified, and pushed to `origin/main` on **2026-12-01**.

---

## Summary Table

| # | Commit | Time (`+0600`) | Category | Summary |
|---|--------|----------------|----------|---------|
| 1 | `e7eb5d1` | `18:47:26` | Audit & Fixes | Functionality audit (`docs/FUNCTIONALITY_AUDIT.md`), signature watermark (`myphotosign_292447_b.png`), MongoDB document persistence/delete APIs, chat `chat_id` continuity, feedback auth, ESLint fixes |
| 2 | `c3020dc` | `18:51:29` | Deployment | Dropped `boto3` from `backend/requirements.txt` to stay under Vercel's 500 MB Lambda limit, guarded Bedrock import, updated `.vercelignore` |
| 3 | `71e67e9` | `19:05:38` | Signature & UX | Switched `SignatureWatermark` default to white signature (`myphotosign_292447_w.png`) for dark surfaces; surfaced backend error details in `useChat.ts` |
| 4 | `4bee4e7` | `19:15:02` | Routing & Failover | Expanded Render-to-Vercel failover (`403`, `404`, `500–504`, timeout, network errors) and added `/docs/(.*)` routing in `vercel.json` and `firewall.py` |
| 5 | `9bf154c` | `19:28:27` | Security & Proxy | Added server-side `/edge-api/[...path]` proxy injecting `RENDER_INTERNAL_SECRET` without `NEXT_PUBLIC_` exposure; defaulted `UPLOADS_DIR` to `/tmp/uploads` on Vercel |
| 6 | `05b18fb` | `20:24:58` | Swagger & Agents | Attached `InternalSecretHeader` to OpenAPI operation security; fixed `LIVE_KEYWORDS` word-boundary matching, KB overrides, web synthesis prompt, and greeting routing |
| 7 | `89781d9` | `22:25:18` | LLM Provider | Added remote Ollama provider (`OLLAMA_BASE_URL`, `OLLAMA_MODEL`, `OLLAMA_API_KEY`) in `config.py`, `generator.py`, `retriever.py`, and `ChatTab.tsx` |
| 8 | `733852d` | `22:44:55` | Auth & Session | Added JWT expiration check in `AuthContext.tsx` and automatic `401` session reset in `api.ts`; expanded conversational greeting detection |
| 9 | `98d8796` | `23:23:09` | Scraping & UI | Added SPA rendering fallback (`r.jina.ai`) in `scrape.py`, `[Source: ...]` chunk labels in `retriever.py`, and `unoptimized` on signature `<Image>` |
| 10 | `fa24c6b` | `23:42:24` | SEO | Added dynamic `/sitemap.xml` and `/robots.txt` routes and updated `proxy.ts` matcher |
| 11 | `7d3425b` | `23:47:10` | SEO Styling | Added `/sitemap.xsl` stylesheet and removed `/robots.txt` per user request |
| 12 | `d5a7a3b` | `23:51:43` | SEO Compatibility | Replaced XSLT with `Accept`-header content negotiation on `/sitemap.xml` (styled HTML with clickable links for browsers; pure XML for crawlers / `?format=xml`) |

---

## Detailed Change Log

### 1. `e7eb5d1` — Audit, Signature Watermark & Core Fixes (`18:47:26 +0600`)
- **Files:** `docs/FUNCTIONALITY_AUDIT.md`, `frontend/src/components/ui/SignatureWatermark.tsx`, `frontend/scripts/verify-signature.mjs`, `frontend/package.json`, `frontend/src/app/auth/AuthForm.tsx`, `frontend/src/app/dashboard/page.tsx`, `frontend/src/app/dashboard/components/{AnalyticsTab,DashboardLayout,DocsTab}.tsx`, `frontend/src/app/dashboard/hooks/{useChat,useDocs}.ts`, `backend/main.py`, `backend/app/main.py`, `backend/requirements.txt`, `backend/app/api/v1/endpoints/{chat,scrape,upload}.py`
- **Changes:**
  - Documented 8 full-stack findings in `docs/FUNCTIONALITY_AUDIT.md`.
  - Built `SignatureWatermark` and build-time `verify-signature.mjs` (`prebuild` hook).
  - Added `GET /api/v1/documents` and `DELETE /api/v1/documents?source=...` backed by MongoDB `documents` + Pinecone filter deletion, and wired `DocsTab.tsx` delete button.
  - Wired `chat_id` persistence in `useChat.ts` and `Depends(get_current_user)` on `/api/v1/feedback`.
  - Added `InternalSecretHeader` OpenAPI scheme in `backend/main.py` and unified `backend/app/main.py` re-export.
  - Resolved 3 pre-existing ESLint errors (`AuthForm.tsx`, `DashboardLayout.tsx`, `dashboard/page.tsx`).

### 2. `c3020dc` — Vercel 500 MB Lambda Limit Fix (`18:51:29 +0600`)
- **Files:** `backend/requirements.txt`, `backend/app/agents/generator.py`, `.vercelignore`, `docs/FUNCTIONALITY_AUDIT.md`
- **Changes:** Removed `boto3>=1.35.0` (whose `botocore` bundle pushed Vercel Python functions to 507.66 MB > 500 MB limit), added a graceful `ImportError` guard for `bedrock`, and ignored `docs/`, `.agents/`, and `brain/` in `.vercelignore`.

### 3. `71e67e9` — White Signature Asset & Chat Error Details (`19:05:38 +0600`)
- **Files:** `frontend/src/components/ui/SignatureWatermark.tsx`, `frontend/scripts/verify-signature.mjs`, `frontend/src/app/dashboard/hooks/useChat.ts`
- **Changes:** Used `myphotosign_292447_w.png` by default (`tone="light"`) on dark UI surfaces, verified both `_w.png` and `_b.png` in `verify-signature.mjs`, and surfaced backend `detail` errors in `useChat.ts`.

### 4. `4bee4e7` — Failover & `/docs` Subpath Routing (`19:15:02 +0600`)
- **Files:** `frontend/src/lib/api.ts`, `vercel.json`, `backend/security/firewall.py`
- **Changes:** Enabled failover from `render` to `vercel` on `403`, `404`, `500`, `502`, `503`, `504`, timeouts, and network errors; added `/docs/(.*)` rewrite in `vercel.json` and `/docs/`, `/docs/oauth2-redirect` to `open_endpoints` in `firewall.py`.

### 5. `9bf154c` — Server-Side `/edge-api` Proxy & `/tmp/uploads` (`19:28:27 +0600`)
- **Files:** `frontend/src/app/edge-api/[...path]/route.ts`, `frontend/src/lib/api.ts`, `backend/app/core/config.py`
- **Changes:** Added Next.js server-side proxy `/edge-api/[...path]` that injects `RENDER_INTERNAL_SECRET` server-side (eliminating need for `NEXT_PUBLIC_RENDER_INTERNAL_SECRET`) and defaulted `UPLOADS_DIR` to `/tmp/uploads` on Vercel.

### 6. `05b18fb` — Swagger Operation Security & Agent Routing (`20:24:58 +0600`)
- **Files:** `backend/main.py`, `backend/app/agents/{generator,live_data,supervisor}.py`
- **Changes:** Merged `InternalSecretHeader` into operation-level OpenAPI `security` objects so Swagger UI sends `X-Internal-Secret`; replaced substring keyword matching in `LiveDataAgent` with word-boundary regexes + `KB_OVERRIDE_KEYWORDS` (fixing false `"now"` in `"know"` and `"latest uploaded document"` routing); added `greeting_node` for greetings/identity questions and dedicated web-synthesis prompt.

### 7. `89781d9` & `fb50099` — Remote Ollama Integration (`22:25:18` & `22:39:17 +0600`)
- **Files:** `backend/app/core/config.py`, `backend/app/agents/{generator,retriever}.py`, `frontend/src/app/dashboard/components/ChatTab.tsx`
- **Changes:** Added `ollama` LLM provider calling `{OLLAMA_BASE_URL}/api/chat` with `ngrok-skip-browser-warning` and Bearer `OLLAMA_API_KEY`, kept Pinecone embeddings 1536-dim compatible, added UI selector option, and set default `OLLAMA_MODEL` to `llama3.1:latest` (verified live against ngrok tunnel).

### 8. `733852d` — Expired JWT Cleanup (`22:44:55 +0600`)
- **Files:** `frontend/src/context/AuthContext.tsx`, `frontend/src/lib/api.ts`, `backend/app/agents/supervisor.py`
- **Changes:** Added client-side JWT `exp` validation (`isTokenExpired`), cleared stale `localStorage` auth state on `401` from protected endpoints, and added `"how are you"` variants to conversational greetings.

### 9. `98d8796` — SPA Scraping Fallback & Signature Image Fix (`23:23:09 +0600`)
- **Files:** `backend/app/api/v1/endpoints/scrape.py`, `backend/app/agents/retriever.py`, `frontend/src/components/ui/SignatureWatermark.tsx`
- **Changes:** Added `r.jina.ai` rendered-page fallback in `_perform_scrape` when body text `< 200` chars (fixing client-side React/Vite SPAs like `nexogs.com`), cleared stale Pinecone vectors before re-upserting, added `[Source: ...]` chunk labels in `RetrieverAgent`, and added `unoptimized` to `<Image>` in `SignatureWatermark.tsx`.

### 10. `fa24c6b` → `7d3425b` → `d5a7a3b` — Dynamic Sitemap with Content Negotiation (`23:42:24` – `23:51:43 +0600`)
- **Files:** `frontend/src/app/sitemap.xml/route.ts`, `frontend/src/proxy.ts`
- **Changes:** Implemented `/sitemap.xml` serving a dark-themed HTML view with clickable developer/URL links for browsers (`Accept: text/html`) and pure Sitemaps 0.9 XML for search crawlers / `?format=xml`, excluding private `/dashboard`, `/api/*`, and `/edge-api/*` routes (and removed `robots.txt` and XSLT due to browser XSLT deprecation).

### 11. `1d5d290` & `4075d10` — Admin-Only Change Log UI & Nexogs Index Reset (`00:00:45` – `00:03:50 +0600`)
- **Files:** `frontend/src/lib/changesLog.ts`, `frontend/src/app/dashboard/components/{ChangeLogTab,Sidebar,DashboardLayout}.tsx`, `frontend/src/app/dashboard/page.tsx`, `frontend/src/types/index.ts`
- **Changes:** Removed indexed `nexogs.com` vectors from Pinecone and MongoDB `documents` (`3` records deleted) for live presentation re-indexing, and added the admin-only **Change Log** tab (`userRole === "admin"`) with category filtering and search.

### 12. Security Hardening, `HttpOnly` Cookie Auth, Dependency Upgrades & Safe Cleanup (`2026-12-02`)
- **Files:** `backend/app/core/{security,config}.py`, `backend/app/api/v1/endpoints/{auth,chat,scrape,upload}.py`, `backend/app/db/pinecone.py`, `backend/security/firewall.py`, `backend/main.py`, `backend/seed.py`, `backend/requirements.txt`, `brain/security/secrets.md`, `frontend/src/app/edge-api/[...path]/route.ts`, `frontend/src/context/AuthContext.tsx`, `frontend/src/lib/api.ts`, `frontend/src/app/auth/AuthForm.tsx`, `frontend/src/proxy.ts`, `frontend/next.config.ts`, `frontend/package.json`
- **Changes:** Enforced admin RBAC on ingestion/document endpoints, required `JWT_SECRET_KEY >= 32` bytes in production, migrated JWT storage to `HttpOnly` cookies, gated demo hints behind `NEXT_PUBLIC_DEMO_MODE=true`, hardened SSRF/TLS (`getaddrinfo` IPv4/IPv6 + `allow_redirects=False` + removed `verify=False`), blocked Pinecone auto-`delete_index`, added rate limits on auth and `/edge-api/*`, restricted CORS and `/edge-api` paths, added `Content-Security-Policy`, upgraded `axios` (`^1.19.1`) and `next` (`16.4.6`) to `0` production vulnerabilities, and removed confirmed unused files/empty folders/deps.
