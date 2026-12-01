# Nexus Enterprise Intelligence Platform — Functionality Audit

**Audit Date:** 2026-12-01  
**Scope:** Full-stack inventory across `backend/` (FastAPI, LangGraph agents, firewall middleware) and `frontend/` (Next.js App Router, dashboard components, hooks, API client).

---

## 1. Summary of Findings

| # | Severity | Feature / Module | Primary File(s) | Status |
|---|----------|-----------------|-----------------|--------|
| 1 | High | Swagger UI / Direct Render API Invocation (`403 Access Denied`) | `backend/security/firewall.py`, `backend/main.py`, `frontend/src/lib/api.ts` | Misaligned security boundary |
| 2 | High | Delete Source Button in Knowledge Base | `frontend/src/app/dashboard/components/DocsTab.tsx` | Dead UI control (no handler or API) |
| 3 | Medium | Knowledge Base File List Persistence | `frontend/src/app/dashboard/hooks/useDocs.ts` | Ephemeral client state only |
| 4 | Medium | Chat Session Continuity (`chat_id` omitted) | `frontend/src/app/dashboard/hooks/useChat.ts`, `backend/app/api/v1/endpoints/chat.py` | Creates new session per message |
| 5 | Medium | Missing Dependencies (`boto3`, `openpyxl`) | `backend/requirements.txt`, `backend/app/agents/generator.py`, `backend/app/api/v1/endpoints/upload.py` | Runtime `ImportError` on Bedrock / Excel |
| 6 | Medium | Unauthenticated Feedback Endpoint | `backend/app/api/v1/endpoints/chat.py` | Missing auth dependency |
| 7 | Low | Hardcoded Compliance & Analytics Signals | `frontend/src/app/dashboard/components/AnalyticsTab.tsx` | Static mock data in UI |
| 8 | Low | Duplicate Stale FastAPI Entrypoint | `backend/app/main.py` vs `backend/main.py` | Outdated duplicate app instance |

---

## 2. Detailed Root Cause Analysis & Recommendations

### 1. Direct Backend / Swagger UI Invocation Returns `403 Access Denied`
- **Feature / Module:** Backend Application Firewall & Swagger Docs (`POST /api/v1/scrape` and protected routes)
- **File Path(s):** `backend/security/firewall.py`, `backend/main.py`, `frontend/src/lib/api.ts`
- **Observed Symptom:** Visiting `https://nexus-enterprise-intelligence-platform.onrender.com/docs` and executing `/api/v1/scrape` (or `/chat`, `/upload`, `/ingest-local`) returns HTTP `403 Forbidden`:
  ```json
  {
    "error": "Access Denied",
    "detail": "Direct backend invocation forbidden. Missing or invalid internal security header."
  }
  ```
- **Root Cause Analysis:**
  1. `BackendFirewallMiddleware` in `backend/security/firewall.py` (lines 33–47) exempts `/docs`, `/openapi.json`, and `/redoc` from the `X-Internal-Secret` check, allowing Swagger UI to load publicly.
  2. However, lines 73–90 enforce `X-Internal-Secret == RENDER_INTERNAL_SECRET` on all non-open routes for non-localhost requests, and FastAPI's OpenAPI schema does not expose an `X-Internal-Secret` header input in Swagger UI.
  3. Furthermore, `frontend/src/lib/api.ts` (lines 98–103) reads `NEXT_PUBLIC_RENDER_INTERNAL_SECRET` in browser code: if unset, frontend failover to Render always fails with `403`; if set, the `NEXT_PUBLIC_*` variable is exposed in client-side JavaScript bundles.
- **Recommended Fix:**
  - Route Render backend calls through a server-side Next.js API proxy (e.g., `/api/proxy/[...path]`) that injects `RENDER_INTERNAL_SECRET` server-side instead of `NEXT_PUBLIC_RENDER_INTERNAL_SECRET`.
  - Either disable `/docs` in production when `RENDER_INTERNAL_SECRET` is active, or document/configure an OpenAPI APIKey security scheme (`X-Internal-Secret`) for authorized Swagger testing.

---

### 2. Dead "Delete Source" Button in Knowledge Base (`DocsTab`)
- **Feature / Module:** Knowledge Base Document Deletion
- **File Path(s):** `frontend/src/app/dashboard/components/DocsTab.tsx` (lines 99–103), `frontend/src/app/dashboard/hooks/useDocs.ts`
- **Observed Symptom:** Clicking the trash icon (`aria-label="Delete source"`) on an indexed document row does nothing.
- **Root Cause Analysis:** The `<button>` element in `DocsTab.tsx` has no `onClick` handler, `useDocs.ts` exposes no delete function, and the backend has no `DELETE /api/v1/documents/{source}` endpoint to remove vectors from Pinecone (`vector_store.index.delete(filter={"source": ...})`).
- **Recommended Fix:** Add a `DELETE` endpoint in `backend/app/api/v1/endpoints/upload.py` (or a dedicated `documents.py` router) guarded by `get_current_user`, and wire `handleDeleteSource` in `useDocs.ts` and `DocsTab.tsx`.

---

### 3. Knowledge Base File List Is Ephemeral (Lost on Refresh)
- **Feature / Module:** Knowledge Base Document Listing
- **File Path(s):** `frontend/src/app/dashboard/hooks/useDocs.ts` (line 8)
- **Observed Symptom:** Uploaded files and scraped URLs disappear from the table and metric cards after a page reload.
- **Root Cause Analysis:** `useDocs` initializes `files` as an empty local `useState<string[]>([])` and never fetches indexed sources from the backend or persists them in a database collection.
- **Recommended Fix:** Persist ingested document/URL metadata in MongoDB during `/upload` and `/scrape`, expose `GET /api/v1/documents`, and fetch it on mount in `useDocs.ts`.

---

### 4. Chat Session Continuity Broken (`chat_id` Not Tracked)
- **Feature / Module:** Multi-turn Chat Persistence
- **File Path(s):** `frontend/src/app/dashboard/hooks/useChat.ts` (lines 41–45), `backend/app/api/v1/endpoints/chat.py` (lines 43–60, 81)
- **Observed Symptom:** Every message sent from the dashboard creates a separate `Chat` document in MongoDB instead of appending to the active conversation.
- **Root Cause Analysis:** `backend/app/api/v1/endpoints/chat.py` returns `response["chat_id"] = chat.id`, but `useChat.ts` never stores `chat_id` in state and never sends `chat_id` in subsequent `POST /api/v1/chat` payloads.
- **Recommended Fix:** Store `chatId` in `useChat.ts` from `response.data.chat_id` and include `chat_id` in `api.post("/api/v1/chat", ...)` requests.

---

### 5. Missing Python Dependencies for Bedrock & Excel Uploads
- **Feature / Module:** AWS Bedrock LLM Provider & `.xlsx`/`.xls` Ingestion
- **File Path(s):** `backend/requirements.txt`, `backend/app/agents/generator.py` (line 55), `backend/app/api/v1/endpoints/upload.py` (line 21)
- **Observed Symptom:** Selecting `AWS Bedrock (Llama 3)` in the chat provider dropdown or uploading an `.xlsx`/`.xls` file fails at runtime with `ModuleNotFoundError` / `ImportError`.
- **Root Cause Analysis:** `generator.py` imports `boto3` and `upload.py` calls `pd.read_excel(...)` (which requires `openpyxl` / `xlrd`), but neither `boto3` nor `openpyxl` is listed in `backend/requirements.txt`. Note: bundling `boto3` (+`botocore`) exceeds Vercel's 500 MB Python Lambda limit (`507.66 MB`).
- **Recommended Fix:** Add `openpyxl>=3.1.0` to `backend/requirements.txt`, keep `boto3` optional so Vercel stays under 500 MB, and raise a clear `RuntimeError` when `bedrock` is selected without `boto3` installed.

---

### 6. Unauthenticated `/api/v1/feedback` Endpoint
- **Feature / Module:** Reinforcement Learning Feedback Endpoint
- **File Path(s):** `backend/app/api/v1/endpoints/chat.py` (lines 93–100)
- **Observed Symptom:** `POST /api/v1/feedback` accepts requests without a JWT bearer token, unlike `/chat`, `/upload`, `/scrape`, and `/ingest-local`.
- **Root Cause Analysis:** `feedback_endpoint` omits `current_user: User = Depends(get_current_user)`.
- **Recommended Fix:** Add `current_user: User = Depends(get_current_user)` to `feedback_endpoint`.

---

### 7. Hardcoded Compliance & Analytics Signals
- **Feature / Module:** Compliance Command Center (`AnalyticsTab`)
- **File Path(s):** `frontend/src/app/dashboard/components/AnalyticsTab.tsx` (lines 17–24, 41–45)
- **Observed Symptom:** Metrics (`Grounded responses: 100%`, `Agent stages: 4`, `Access model: JWT`) and `complianceSignals` are static constants rather than live telemetry.
- **Root Cause Analysis:** No backend analytics/telemetry endpoint exists, so `AnalyticsTab` renders hardcoded placeholder values.
- **Recommended Fix:** Add a `GET /api/v1/admin/metrics` endpoint aggregating MongoDB chat/compliance logs and Pinecone index stats, and fetch it in `AnalyticsTab.tsx`.

---

### 8. Duplicate Stale FastAPI Entrypoint (`backend/app/main.py`)
- **Feature / Module:** Backend Application Entrypoint
- **File Path(s):** `backend/app/main.py` vs `backend/main.py`
- **Observed Symptom:** Running `uvicorn app.main:app` starts an app without `init_db()`, without `BackendFirewallMiddleware`, and with `allow_origins=["*"]` + `allow_credentials=True`.
- **Root Cause Analysis:** `backend/app/main.py` is an older entrypoint superseded by `backend/main.py` (which `vercel.json` and `uvicorn main:app` use).
- **Recommended Fix:** Remove `backend/app/main.py` or re-export `app` from `backend/main.py` so only one canonical FastAPI app configuration exists.
