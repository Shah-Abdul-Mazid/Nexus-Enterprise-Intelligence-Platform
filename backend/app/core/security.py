import logging
import os
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional

import bcrypt
from jose import JWTError, jwt

logger = logging.getLogger("nexus.security")

_IS_PRODUCTION = bool(
    os.getenv("VERCEL")
    or os.getenv("RENDER")
    or os.getenv("ENV", "").strip().lower() == "production"
)

_configured_secret = (os.getenv("JWT_SECRET_KEY") or os.getenv("SECRET_KEY") or "").strip()

if _IS_PRODUCTION:
    if len(_configured_secret.encode("utf-8")) < 32:
        raise RuntimeError(
            "JWT_SECRET_KEY must be set and at least 32 bytes in production."
        )
    SECRET_KEY = _configured_secret
elif _configured_secret:
    SECRET_KEY = _configured_secret
else:
    logger.warning(
        "[Security] JWT_SECRET_KEY not set in local dev; generating ephemeral signing key."
    )
    SECRET_KEY = secrets.token_urlsafe(32)

ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "60"))


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verifies password using direct bcrypt to avoid passlib wrap bug."""
    if not plain_password or not hashed_password:
        return False
    try:
        plain_bytes = plain_password.encode("utf-8")[:72]
        hash_bytes = (
            hashed_password.encode("utf-8")
            if isinstance(hashed_password, str)
            else hashed_password
        )
        return bcrypt.checkpw(plain_bytes, hash_bytes)
    except Exception as e:
        logger.warning("[Security] Password verification error: %s", type(e).__name__)
        return False


def get_password_hash(password: str) -> str:
    """Hashes password using direct bcrypt."""
    plain_bytes = password.encode("utf-8")[:72]
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(plain_bytes, salt).decode("utf-8")


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    to_encode = data.copy()
    now = datetime.now(timezone.utc)
    if expires_delta:
        expire = now + expires_delta
    else:
        expire = now + timedelta(minutes=15)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt
