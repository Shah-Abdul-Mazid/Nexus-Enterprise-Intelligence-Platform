import os

import uvicorn
from app.api.v1.endpoints import admin, auth, chat, scrape, upload
from app.core.config import settings
from app.db.database import init_db
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.openapi.utils import get_openapi
from security.firewall import BackendFirewallMiddleware

# ─── Application ──────────────────────────────────────────────────────────────
app = FastAPI(
    title=settings.PROJECT_NAME,
    description="Enterprise Multi-Agent RAG Platform",
    version="1.0.0",
)


# Ensure MongoDB indexes on startup safely
@app.on_event("startup")
async def startup_event():
    init_db()


# ─── CORS Configuration ───────────────────────────────────────────────────────
_is_production = bool(
    os.getenv("VERCEL")
    or os.getenv("RENDER")
    or os.getenv("ENV", "").strip().lower() == "production"
)

cors_origins: list[str] = ["https://nexus-enterprise-intelligence-platform.vercel.app"]
if not _is_production:
    cors_origins.extend(["http://localhost:3000", "http://127.0.0.1:3000"])

for env_key in ("FRONTEND_URL", "VERCEL_PROJECT_PRODUCTION_URL", "VERCEL_URL"):
    val = os.getenv(env_key, "").strip().rstrip("/")
    if val:
        if not val.startswith("http://") and not val.startswith("https://"):
            val = f"https://{val}"
        if val not in cors_origins:
            cors_origins.append(val)

raw_allowed = os.getenv("ALLOWED_ORIGINS", "")
if raw_allowed:
    for origin in raw_allowed.split(","):
        cleaned = origin.strip().rstrip("/")
        if cleaned:
            if not cleaned.startswith("http://") and not cleaned.startswith("https://"):
                cleaned = f"https://{cleaned}"
            if cleaned not in cors_origins:
                cors_origins.append(cleaned)

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"],
    allow_headers=[
        "Content-Type",
        "Authorization",
        "X-Internal-Secret",
        "Accept",
        "Origin",
        "X-Requested-With",
    ],
    expose_headers=["X-Process-Time", "Content-Length"],
)

# ─── Mount Application Firewall Middleware ─────────────────────────────────────
INTERNAL_SECRET = os.getenv("RENDER_INTERNAL_SECRET", "")
app.add_middleware(
    BackendFirewallMiddleware,
    internal_secret=INTERNAL_SECRET,
    max_payload_bytes=25 * 1024 * 1024,
)

# ─── Routers ───────────────────────────────────────────────────────────────────
app.include_router(auth.router, prefix="/api/v1/auth", tags=["Auth"])
app.include_router(chat.router, prefix="/api/v1", tags=["Chat"])
app.include_router(upload.router, prefix="/api/v1", tags=["Upload"])
app.include_router(scrape.router, prefix="/api/v1", tags=["Scrape"])
app.include_router(admin.router, prefix="/api/v1", tags=["Admin"])


# ─── Health Checks ──────────────────────────────────────────────────────────────
@app.get("/")
@app.get("/health")
async def root():
    return {"status": "online"}


# ─── Entry Point ───────────────────────────────────────────────────────────────
def custom_openapi():
    if app.openapi_schema:
        return app.openapi_schema
    openapi_schema = get_openapi(
        title=app.title,
        version=app.version,
        description=app.description,
        routes=app.routes,
    )
    if INTERNAL_SECRET:
        components = openapi_schema.setdefault("components", {})
        security_schemes = components.setdefault("securitySchemes", {})
        security_schemes["InternalSecretHeader"] = {
            "type": "apiKey",
            "in": "header",
            "name": "X-Internal-Secret",
            "description": "Internal firewall secret required for direct non-localhost invocations.",
        }
        openapi_schema["security"] = [{"InternalSecretHeader": []}]
        # Operation-level security (e.g. OAuth2PasswordBearer) overrides top-level security in OpenAPI 3.x,
        # so attach InternalSecretHeader to every operation that declares security.
        for path_item in openapi_schema.get("paths", {}).values():
            if not isinstance(path_item, dict):
                continue
            for operation in path_item.values():
                if not isinstance(operation, dict):
                    continue
                op_security = operation.get("security")
                if isinstance(op_security, list):
                    for sec_req in op_security:
                        if isinstance(sec_req, dict):
                            sec_req["InternalSecretHeader"] = []
    app.openapi_schema = openapi_schema
    return app.openapi_schema


app.openapi = custom_openapi


if __name__ == "__main__":
    print(f"Starting {settings.PROJECT_NAME}...")
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
