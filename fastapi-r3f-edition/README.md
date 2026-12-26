# Nihongo Sensei — FastAPI + React Three Fiber Edition

This standalone self-hosted companion edition mirrors the live preview app using **Python FastAPI + Motor (async MongoDB) + WebSockets** on the backend and **React + React Three Fiber (`@react-three/fiber`, `@react-three/drei`)** on the frontend.

Because both editions share the exact same MongoDB collections and portable password hash format (`scrypt$16384$8$1$<salt>$<hash>`), accounts created in either edition work seamlessly in the other.

## Prerequisites
- Python 3.11+
- Node.js 20+
- MongoDB Atlas free tier (M0) connection string (`MONGODB_URI`)
- Gemini API key (`GEMINI_API_KEY`)
- Optional: `POLY_PIZZA_API_KEY` to expand live CC0 `.glb` object search

## Quick Start with Docker Compose
1. Copy `backend/.env.example` to `backend/.env` and fill in `GEMINI_API_KEY` and `MONGODB_URI`.
2. Run:
   ```bash
   docker compose up --build
   ```
3. Open:
   - Frontend (React Three Fiber): `http://localhost:5173`
   - Backend API docs (FastAPI): `http://localhost:8000/docs`

## Local Development (Without Docker)

### Backend (FastAPI)
```bash
cd backend
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

### Frontend (React Three Fiber)
```bash
cd frontend
npm install
npm run dev
```

## Shared 4-Tier Dynamic 3D Object Loading
1. **Verified CC0 `.glb` Proxy (`/api/objects/glb/{slug}`)**: SSRF-safe allowlist proxy with binary `glTF` magic-byte verification, loaded automatically via drei's `useGLTF`.
2. **Curated Japanese Blueprints**: Instant procedural Three.js props when no external `.glb` is cached.
3. **AI-Synthesized Safe JSON Blueprints**: Generated via Gemini and cached in MongoDB `objects_3d` (~2–4 KB, zero `eval`).
4. **Wooden *Ema* Plaque Fallback**: Always-valid 3D kanji card so every lesson object stays interactive.
