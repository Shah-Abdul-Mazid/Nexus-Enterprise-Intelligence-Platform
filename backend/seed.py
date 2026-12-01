"""
Database Seeder Script (MongoDB)
=================================
Seeds Admin and User accounts into MongoDB using environment variables
rather than hardcoded credentials.

Required env vars:
    SEED_ADMIN_PASSWORD   (required to seed admin@nexus.org)
    SEED_USER_PASSWORD    (required to seed user@nexus.org)

Optional env vars:
    SEED_ADMIN_EMAIL      (default: admin@nexus.org)
    SEED_USER_EMAIL       (default: user@nexus.org)
"""
import os
import sys

sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from app.core.security import get_password_hash
from app.db.database import get_database
from app.db.models import User


def _build_seed_users():
    users = []
    admin_pw = os.getenv("SEED_ADMIN_PASSWORD", "").strip()
    user_pw = os.getenv("SEED_USER_PASSWORD", "").strip()

    if admin_pw:
        users.append(
            {
                "full_name": os.getenv("SEED_ADMIN_NAME", "Nexus Admin"),
                "email": os.getenv("SEED_ADMIN_EMAIL", "admin@nexus.org").strip().lower(),
                "password": admin_pw,
                "role": "admin",
            }
        )
    if user_pw:
        users.append(
            {
                "full_name": os.getenv("SEED_USER_NAME", "Nexus User"),
                "email": os.getenv("SEED_USER_EMAIL", "user@nexus.org").strip().lower(),
                "password": user_pw,
                "role": "user",
            }
        )
    return users


def seed():
    seed_users = _build_seed_users()
    if not seed_users:
        raise RuntimeError(
            "No seed passwords configured. Set SEED_ADMIN_PASSWORD and/or SEED_USER_PASSWORD."
        )

    db = get_database()
    if db is None:
        raise RuntimeError("MongoDB database is unavailable.")

    db["users"].create_index("email", unique=True)

    seeded = 0
    for user_data in seed_users:
        existing = db["users"].find_one({"email": user_data["email"]})
        if existing:
            db["users"].update_one(
                {"email": user_data["email"]},
                {"$set": {"hashed_password": get_password_hash(user_data["password"])}},
            )
            print(f"[UPDATED] Password updated for role={user_data['role']}")
        else:
            doc = User.new_doc(
                email=user_data["email"],
                hashed_password=get_password_hash(user_data["password"]),
                full_name=user_data["full_name"],
                role=user_data["role"],
            )
            db["users"].insert_one(doc)
            print(f"[CREATED] Seeded account with role={user_data['role']}")
        seeded += 1

    print(f"Seeding complete! {seeded} account(s) processed.")


if __name__ == "__main__":
    seed()
