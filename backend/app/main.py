"""Canonical FastAPI entrypoint re-export.

Keeps `uvicorn app.main:app` aligned with `backend/main.py` (firewall, CORS, DB init).
"""

from main import app

__all__ = ["app"]
