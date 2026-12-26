import os
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from typing import Optional

from bson import ObjectId
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Header, HTTPException, Query, Response, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from .db import close_db, connect_db, get_db, get_db_status
from .gemini_service import (
    ask_jlpt_guide,
    coach_turn_reply,
    generate_personalized_lesson,
    synthesize_object_blueprint,
    synthesize_tts_wav,
)
from .glb_proxy import fetch_and_cache_glb, resolve_glb_candidate
from .schemas import (
    GenerateLessonRequest,
    JlptSearchRequest,
    LoginRequest,
    NotebookCreateRequest,
    NotebookMasteryPatch,
    ProfilePatchRequest,
    RegisterRequest,
    VoiceTtsRequest,
    VoiceTurnRequest,
)
from .security import (
    generate_session_token,
    hash_password,
    hash_session_token,
    normalize_object_slug,
    verify_password,
)

load_dotenv()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    await connect_db()
    yield
    await close_db()


app = FastAPI(title="Nihongo Sensei API (FastAPI Edition)", lifespan=lifespan)

origins = [o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def map_user(doc: dict) -> dict:
    created = doc.get("createdAt")
    return {
        "id": str(doc["_id"]),
        "email": doc.get("email", ""),
        "displayName": doc.get("displayName", "Learner"),
        "jlptLevel": doc.get("jlptLevel", "N5"),
        "track": doc.get("track", "daily-life"),
        "politenessDefault": doc.get("politenessDefault", "polite"),
        "showFurigana": bool(doc.get("showFurigana", True)),
        "showRomaji": bool(doc.get("showRomaji", True)),
        "onboardingComplete": bool(doc.get("onboardingComplete", False)),
        "streakDays": int(doc.get("streakDays", 1)),
        "lastStudyDate": doc.get("lastStudyDate"),
        "completedLessonsCount": int(doc.get("completedLessonsCount", 0)),
        "createdAt": created.isoformat() if isinstance(created, datetime) else str(created or ""),
    }


async def get_current_user(authorization: Optional[str] = Header(default=None)) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Authentication required.")
    db = get_db()
    if db is None:
        raise HTTPException(status_code=503, detail=get_db_status()["message"])
    token = authorization[7:].strip()
    token_hash = hash_session_token(token)
    session = await db.sessions.find_one({"tokenHash": token_hash})
    if not session:
        raise HTTPException(status_code=401, detail="Session expired or invalid.")
    uid = session.get("userId")
    try:
        user_doc = await db.users.find_one({"_id": ObjectId(uid)})
    except Exception:
        user_doc = await db.users.find_one({"_id": uid})
    if not user_doc:
        raise HTTPException(status_code=401, detail="Account not found.")
    return map_user(user_doc)


async def create_session(user_id: str) -> str:
    db = get_db()
    token = generate_session_token()
    expires = datetime.now(timezone.utc) + timedelta(days=14)
    await db.sessions.insert_one(
        {
            "tokenHash": hash_session_token(token),
            "userId": user_id,
            "expiresAt": expires,
        }
    )
    return token


@app.get("/api/health")
async def health():
    status = get_db_status()
    return {
        "ok": True,
        "dbConnected": status["connected"],
        "dbMessage": status["message"],
        "geminiConfigured": bool(os.getenv("GEMINI_API_KEY", "").strip()),
        "polyPizzaConfigured": bool(os.getenv("POLY_PIZZA_API_KEY", "").strip()),
    }


@app.post("/api/auth/register", status_code=201)
async def register(payload: RegisterRequest):
    db = get_db()
    if db is None:
        raise HTTPException(status_code=503, detail=get_db_status()["message"])
    email = payload.email.lower()
    if await db.users.find_one({"email": email}):
        raise HTTPException(status_code=409, detail="Email already registered.")
    now = datetime.now(timezone.utc)
    doc = {
        "email": email,
        "passwordHash": hash_password(payload.password),
        "displayName": payload.displayName.strip(),
        "jlptLevel": "N5",
        "track": "daily-life",
        "politenessDefault": "polite",
        "showFurigana": True,
        "showRomaji": True,
        "onboardingComplete": False,
        "streakDays": 1,
        "lastStudyDate": now.date().isoformat(),
        "completedLessonsCount": 0,
        "createdAt": now,
    }
    res = await db.users.insert_one(doc)
    doc["_id"] = res.inserted_id
    token = await create_session(str(res.inserted_id))
    return {"token": token, "user": map_user(doc)}


@app.post("/api/auth/login")
async def login(payload: LoginRequest):
    db = get_db()
    if db is None:
        raise HTTPException(status_code=503, detail=get_db_status()["message"])
    doc = await db.users.find_one({"email": payload.email.lower()})
    if not doc or not verify_password(payload.password, str(doc.get("passwordHash", ""))):
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    token = await create_session(str(doc["_id"]))
    return {"token": token, "user": map_user(doc)}


@app.get("/api/auth/me")
async def me(user: dict = Depends(get_current_user)):
    return {"user": user}


@app.patch("/api/auth/profile")
async def patch_profile(payload: ProfilePatchRequest, user: dict = Depends(get_current_user)):
    db = get_db()
    updates = {k: v for k, v in payload.model_dump().items() if v is not None}
    if updates:
        await db.users.update_one({"_id": ObjectId(user["id"])}, {"$set": updates})
    doc = await db.users.find_one({"_id": ObjectId(user["id"])})
    return {"user": map_user(doc)}


@app.post("/api/auth/logout")
async def logout(authorization: Optional[str] = Header(default=None)):
    db = get_db()
    if db is not None and authorization and authorization.startswith("Bearer "):
        token_hash = hash_session_token(authorization[7:].strip())
        await db.sessions.delete_one({"tokenHash": token_hash})
    return {"ok": True}


@app.get("/api/objects/glb/{slug}")
async def get_object_glb(slug: str):
    key = normalize_object_slug(slug)
    if not key:
        raise HTTPException(status_code=400, detail="Invalid object key.")
    entry = await fetch_and_cache_glb(key)
    if not entry:
        raise HTTPException(status_code=404, detail="No verified GLB cached.")
    body, mime = entry
    return Response(content=body, media_type=mime, headers={"Cache-Control": "public, max-age=86400"})


@app.get("/api/objects/{slug}")
async def get_object(slug: str, name: str = Query(default="")):
    key = normalize_object_slug(slug)
    if not key:
        raise HTTPException(status_code=400, detail="Invalid object key.")
    hint = (name or slug).strip()[:80]
    glb_candidate = await resolve_glb_candidate(key, hint)

    db = get_db()
    if db is not None:
        cached = await db.objects_3d.find_one({"slug": key})
        if cached:
            cached.pop("_id", None)
            if glb_candidate:
                cached["sourceTier"] = "glb_cc0"
                cached["glbUrl"] = f"/api/objects/glb/{key}"
                cached["glbAuthor"] = glb_candidate["author"]
                cached["glbLicense"] = glb_candidate["license"]
            return {"object": cached}

    if os.getenv("GEMINI_API_KEY", "").strip():
        try:
            bp = synthesize_object_blueprint(key, hint)
            if glb_candidate:
                bp["sourceTier"] = "glb_cc0"
                bp["glbUrl"] = f"/api/objects/glb/{key}"
                bp["glbAuthor"] = glb_candidate["author"]
                bp["glbLicense"] = glb_candidate["license"]
            if db is not None:
                await db.objects_3d.update_one(
                    {"slug": key},
                    {"$setOnInsert": {**bp, "hits": 1, "createdAt": datetime.now(timezone.utc)}},
                    upsert=True,
                )
            return {"object": bp}
        except Exception:
            pass

    return {
        "object": {
            "slug": key,
            "objectName": hint,
            "japaneseLabel": hint,
            "reading": "",
            "romaji": key,
            "meaning": hint,
            "culturalNote": "Interactive wooden Ema fallback plaque.",
            "etiquetteTip": "Ask politely: 「これは何ですか？」",
            "sourceTier": "plaque",
            "parts": [],
            "hotspots": [],
        }
    }


@app.post("/api/jlpt/search")
async def jlpt_search(payload: JlptSearchRequest):
    try:
        res = ask_jlpt_guide(payload.question, payload.jlptLevel, payload.region)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc))
    record = {
        "id": f"jlpt_{int(datetime.now(timezone.utc).timestamp() * 1000)}",
        "question": payload.question,
        "jlptLevel": payload.jlptLevel,
        "region": payload.region,
        "answer": res["answer"],
        "sources": res["sources"],
        "createdAt": datetime.now(timezone.utc).isoformat(),
    }
    return {"result": record}


@app.post("/api/lessons/generate", status_code=201)
async def lesson_generate(payload: GenerateLessonRequest):
    try:
        lesson = generate_personalized_lesson(
            payload.topic, payload.jlptLevel, payload.track, payload.politeness
        )
        lesson["id"] = f"les_{int(datetime.now(timezone.utc).timestamp() * 1000)}"
        lesson["createdAt"] = datetime.now(timezone.utc).isoformat()
        return {"lesson": lesson}
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc))


@app.get("/api/notebook")
async def list_notebook(user: dict = Depends(get_current_user)):
    db = get_db()
    cursor = db.notebook_entries.find({"userId": user["id"]}).sort("updatedAt", -1).limit(120)
    entries = []
    async for doc in cursor:
        doc.pop("_id", None)
        if isinstance(doc.get("updatedAt"), datetime):
            doc["updatedAt"] = doc["updatedAt"].isoformat()
        entries.append(doc)
    return {"entries": entries}


@app.post("/api/notebook", status_code=201)
async def create_notebook(payload: NotebookCreateRequest, user: dict = Depends(get_current_user)):
    db = get_db()
    now = datetime.now(timezone.utc)
    entry = {
        "id": f"note_{int(now.timestamp() * 1000)}",
        "userId": user["id"],
        **payload.model_dump(),
        "mastery": "learning",
        "updatedAt": now,
    }
    await db.notebook_entries.insert_one(entry)
    entry.pop("_id", None)
    entry["updatedAt"] = now.isoformat()
    return {"entry": entry}


@app.patch("/api/notebook/{entry_id}")
async def patch_notebook(
    entry_id: str,
    payload: NotebookMasteryPatch,
    user: dict = Depends(get_current_user),
):
    db = get_db()
    doc = await db.notebook_entries.find_one_and_update(
        {"id": entry_id, "userId": user["id"]},
        {"$set": {"mastery": payload.mastery, "updatedAt": datetime.now(timezone.utc)}},
        return_document=True,
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Notebook entry not found.")
    doc.pop("_id", None)
    if isinstance(doc.get("updatedAt"), datetime):
        doc["updatedAt"] = doc["updatedAt"].isoformat()
    return {"entry": doc}


@app.post("/api/voice/tts")
async def voice_tts(payload: VoiceTtsRequest):
    try:
        return synthesize_tts_wav(payload.text, payload.voice)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc))


@app.post("/api/voice/turn")
async def voice_turn(payload: VoiceTurnRequest):
    spoken = (payload.textInput or "").strip()
    if not spoken:
        raise HTTPException(status_code=400, detail="Provide textInput for this companion turn endpoint.")
    try:
        coaching = coach_turn_reply(
            spoken,
            payload.scenarioRole,
            payload.scenarioTitle,
            payload.jlptLevel,
            payload.register,
            [h.model_dump() for h in payload.history],
        )
        try:
            tts = synthesize_tts_wav(coaching.get("replyJapanese", ""), "Puck")
            coaching["replyAudioBase64"] = tts["data"]
            coaching["replyAudioMime"] = tts["mimeType"]
        except Exception:
            pass
        return {"userTranscript": spoken, "coaching": coaching}
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc))


@app.websocket("/api/voice/live")
async def live_voice_ws(ws: WebSocket):
    """WebSocket relay placeholder ready for Gemini Live streaming integration."""
    await ws.accept()
    try:
        await ws.send_json({"type": "ready", "note": "FastAPI WebSocket connected."})
        while True:
            msg = await ws.receive_json()
            if msg.get("type") == "stop":
                break
            await ws.send_json({"type": "ack", "received": msg.get("type", "unknown")})
    except WebSocketDisconnect:
        pass
