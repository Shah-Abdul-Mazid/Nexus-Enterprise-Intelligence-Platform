export interface ChangeLogEntry {
  commit: string;
  timestamp: string;
  category:
    | "Audit & Fixes"
    | "Deployment"
    | "Signature & UX"
    | "Routing & Failover"
    | "Security & Proxy"
    | "Swagger & Agents"
    | "LLM Provider"
    | "Auth & Session"
    | "Scraping & UI"
    | "SEO";
  title: string;
  summary: string;
  files: string[];
}

export const CHANGES_LOG: ChangeLogEntry[] = [
  {
    commit: "pending-push",
    timestamp: "2026-12-02 00:52:00 +0600",
    category: "Security & Proxy",
    title: "Repository cleanup & comprehensive security hardening",
    summary:
      "Enforced admin RBAC on upload/scrape/documents, added production 32-byte JWT fail-fast, migrated auth to HttpOnly cookies via /edge-api, hardened SSRF (IPv4/IPv6 + redirect validation, removed verify=False), restricted CORS and /edge-api allowlist, added CSP, prevented Pinecone index auto-deletion, upgraded axios/next to 0 prod vulnerabilities, and removed unused files/dependencies.",
    files: [
      "backend/app/core/security.py",
      "backend/security/firewall.py",
      "backend/app/api/v1/endpoints/upload.py",
      "backend/app/api/v1/endpoints/scrape.py",
      "backend/app/db/pinecone.py",
      "frontend/src/app/edge-api/[...path]/route.ts",
      "frontend/src/context/AuthContext.tsx",
      "frontend/src/proxy.ts",
    ],
  },
  {
    commit: "4075d10",
    timestamp: "2026-12-02 00:03:50 +0600",
    category: "Audit & Fixes",
    title: "Admin-only Change Log UI & Nexogs index reset",
    summary:
      "Removed indexed nexogs.com data from Pinecone and MongoDB for live presentation re-indexing and added the admin-only Change Log tab in the dashboard.",
    files: [
      "frontend/src/app/dashboard/components/ChangeLogTab.tsx",
      "frontend/src/lib/changesLog.ts",
      "frontend/src/app/dashboard/components/Sidebar.tsx",
      "frontend/src/app/dashboard/page.tsx",
    ],
  },
  {
    commit: "d5a7a3b",
    timestamp: "2026-12-01 23:51:43 +0600",
    category: "SEO",
    title: "Content-negotiated /sitemap.xml replacing XSLT",
    summary:
      "Replaced XSLT (deprecated in modern Chrome) with Accept-header content negotiation so browsers render a styled HTML view with clickable developer/URL links while search crawlers and ?format=xml receive pure Sitemaps 0.9 XML.",
    files: ["frontend/src/app/sitemap.xml/route.ts", "frontend/src/proxy.ts"],
  },
  {
    commit: "7d3425b",
    timestamp: "2026-12-01 23:47:10 +0600",
    category: "SEO",
    title: "Styled XML sitemap & removed robots.txt",
    summary:
      "Removed /robots.txt route per request and styled the XML sitemap output with clickable header attribution links.",
    files: ["frontend/src/app/sitemap.xml/route.ts"],
  },
  {
    commit: "fa24c6b",
    timestamp: "2026-12-01 23:42:24 +0600",
    category: "SEO",
    title: "Dynamic XML sitemap generator",
    summary:
      "Added Sitemaps 0.9 route indexing public pages (/, /auth/login, /auth/register) while excluding /dashboard, /api/*, and /edge-api/*.",
    files: ["frontend/src/app/sitemap.xml/route.ts", "frontend/src/proxy.ts"],
  },
  {
    commit: "98d8796",
    timestamp: "2026-12-01 23:23:09 +0600",
    category: "Scraping & UI",
    title: "SPA rendering fallback, source labels & signature image fix",
    summary:
      "Added r.jina.ai rendered-page fallback for client-side React/Vite SPAs when body text < 200 chars, cleared stale Pinecone chunks before upsert, prefixed chunks with [Source: ...], and added unoptimized to SignatureWatermark <Image>.",
    files: [
      "backend/app/api/v1/endpoints/scrape.py",
      "backend/app/agents/retriever.py",
      "frontend/src/components/ui/SignatureWatermark.tsx",
    ],
  },
  {
    commit: "733852d",
    timestamp: "2026-12-01 22:44:55 +0600",
    category: "Auth & Session",
    title: "JWT expiration detection & automatic 401 session reset",
    summary:
      "Added client-side JWT exp check in AuthContext, cleared stale localStorage credentials on 401 from protected routes, and expanded greeting routing.",
    files: [
      "frontend/src/context/AuthContext.tsx",
      "frontend/src/lib/api.ts",
      "backend/app/agents/supervisor.py",
    ],
  },
  {
    commit: "fb50099",
    timestamp: "2026-12-01 22:39:17 +0600",
    category: "LLM Provider",
    title: "Default OLLAMA_MODEL aligned to llama3.1:latest",
    summary:
      "Updated default OLLAMA_MODEL to llama3.1:latest matching the pulled model on the remote ngrok Ollama instance.",
    files: ["backend/app/core/config.py"],
  },
  {
    commit: "89781d9",
    timestamp: "2026-12-01 22:25:18 +0600",
    category: "LLM Provider",
    title: "Remote Ollama LLM provider integration",
    summary:
      "Added OLLAMA_BASE_URL, OLLAMA_MODEL, and OLLAMA_API_KEY configuration with ngrok header support, kept 1536-dim Pinecone embeddings compatible, and added Ollama to the ChatTab model selector.",
    files: [
      "backend/app/core/config.py",
      "backend/app/agents/generator.py",
      "backend/app/agents/retriever.py",
      "frontend/src/app/dashboard/components/ChatTab.tsx",
    ],
  },
  {
    commit: "05b18fb",
    timestamp: "2026-12-01 20:24:58 +0600",
    category: "Swagger & Agents",
    title: "OpenAPI X-Internal-Secret & LangGraph routing fixes",
    summary:
      "Merged InternalSecretHeader into operation-level OpenAPI security for Swagger UI, replaced substring LIVE_KEYWORDS checks with word-boundary regexes + KB overrides, and added greeting_node.",
    files: [
      "backend/main.py",
      "backend/app/agents/generator.py",
      "backend/app/agents/live_data.py",
      "backend/app/agents/supervisor.py",
    ],
  },
  {
    commit: "9bf154c",
    timestamp: "2026-12-01 19:28:27 +0600",
    category: "Security & Proxy",
    title: "Server-side /edge-api proxy & Vercel /tmp/uploads",
    summary:
      "Created /edge-api/[...path] route handler injecting RENDER_INTERNAL_SECRET server-side without client exposure, and defaulted UPLOADS_DIR to /tmp/uploads on Vercel.",
    files: [
      "frontend/src/app/edge-api/[...path]/route.ts",
      "frontend/src/lib/api.ts",
      "backend/app/core/config.py",
    ],
  },
  {
    commit: "4bee4e7",
    timestamp: "2026-12-01 19:15:02 +0600",
    category: "Routing & Failover",
    title: "Render-to-Vercel failover & /docs subpath routing",
    summary:
      "Expanded api.ts failover from Render to Vercel on 403/404/500-504/timeout/network errors and added /docs/(.*) rewrite plus firewall allowlist entries.",
    files: [
      "frontend/src/lib/api.ts",
      "vercel.json",
      "backend/security/firewall.py",
    ],
  },
  {
    commit: "71e67e9",
    timestamp: "2026-12-01 19:05:38 +0600",
    category: "Signature & UX",
    title: "White signature watermark & surfaced API errors",
    summary:
      "Switched SignatureWatermark default to myphotosign_292447_w.png for dark UI surfaces and surfaced backend detail errors in useChat.ts.",
    files: [
      "frontend/src/components/ui/SignatureWatermark.tsx",
      "frontend/scripts/verify-signature.mjs",
      "frontend/src/app/dashboard/hooks/useChat.ts",
    ],
  },
  {
    commit: "c3020dc",
    timestamp: "2026-12-01 18:51:29 +0600",
    category: "Deployment",
    title: "Vercel 500 MB Python Lambda size fix",
    summary:
      "Removed boto3 from backend/requirements.txt to stay under Vercel's 500 MB function limit, guarded Bedrock imports, and updated .vercelignore.",
    files: [
      "backend/requirements.txt",
      "backend/app/agents/generator.py",
      ".vercelignore",
      "docs/FUNCTIONALITY_AUDIT.md",
    ],
  },
  {
    commit: "e7eb5d1",
    timestamp: "2026-12-01 18:47:26 +0600",
    category: "Audit & Fixes",
    title: "Functionality audit, signature verification & full-stack fixes",
    summary:
      "Completed codebase audit (docs/FUNCTIONALITY_AUDIT.md), added SignatureWatermark + prebuild verification, added MongoDB document listing/deletion APIs, wired chat_id continuity, secured /feedback, and fixed ESLint errors.",
    files: [
      "docs/FUNCTIONALITY_AUDIT.md",
      "backend/app/api/v1/endpoints/upload.py",
      "backend/app/api/v1/endpoints/scrape.py",
      "backend/app/api/v1/endpoints/chat.py",
      "frontend/src/app/dashboard/hooks/useDocs.ts",
      "frontend/src/app/dashboard/components/DocsTab.tsx",
    ],
  },
];
