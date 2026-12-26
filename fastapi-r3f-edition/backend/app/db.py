import os
from typing import Optional
from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase

_client: Optional[AsyncIOMotorClient] = None
_db: Optional[AsyncIOMotorDatabase] = None
_db_message = "MONGODB_URI not configured."


async def connect_db() -> Optional[AsyncIOMotorDatabase]:
    global _client, _db, _db_message
    uri = os.getenv("MONGODB_URI", "").strip()
    db_name = os.getenv("MONGODB_DB_NAME", "nihongo_sensei").strip() or "nihongo_sensei"

    if not uri:
        _db_message = "Set MONGODB_URI in backend/.env to enable MongoDB Atlas accounts and sync."
        return None

    try:
        _client = AsyncIOMotorClient(uri, serverSelectionTimeoutMS=5000)
        await _client.admin.command("ping")
        _db = _client[db_name]
        # Create unique and TTL indexes matching the Node/Express edition
        await _db.users.create_index("email", unique=True)
        await _db.sessions.create_index("tokenHash", unique=True)
        await _db.sessions.create_index("expiresAt", expireAfterSeconds=0)
        await _db.objects_3d.create_index("slug", unique=True)
        await _db.notebook_entries.create_index([("userId", 1), ("updatedAt", -1)])
        await _db.lessons.create_index([("userId", 1), ("createdAt", -1)])
        await _db.jlpt_queries.create_index([("userId", 1), ("createdAt", -1)])
        await _db.practice_sessions.create_index([("userId", 1), ("createdAt", -1)])
        _db_message = "Connected to MongoDB."
        return _db
    except Exception as exc:
        _client = None
        _db = None
        _db_message = f"Unable to connect to MongoDB: {exc}"
        return None


def get_db() -> Optional[AsyncIOMotorDatabase]:
    return _db


def get_db_status() -> dict:
    return {"connected": _db is not None, "message": _db_message}


async def close_db() -> None:
    global _client, _db
    if _client is not None:
        _client.close()
    _client = None
    _db = None
