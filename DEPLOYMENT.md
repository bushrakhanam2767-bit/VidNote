# Deployment Guide — VidNotes AI

This guide covers deploying the VidNotes AI frontend (Vite build) and backend (FastAPI + Uvicorn).

## Overview

| Component | Build artifact | Run command |
|-----------|---------------|-------------|
| Frontend | `dist/` (static) | `vite preview` or any static host |
| Backend | source (no build) | `uvicorn app.main:app --host 0.0.0.0 --port 8000` |

## 1. Backend deployment

From the `backend/` directory:

```bash
# 1. Create environment file from the example
cp .env.example .env
# 2. Edit backend/.env — set GEMINI_API_KEY and CORS_ORIGINS for your domain
# 3. Install dependencies
python -m venv .venv
source .venv/bin/activate        # Windows: .\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
# 4. Run with uvicorn (production workers recommended)
uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 4
```

### Backend environment variables (`backend/.env`)

| Variable | Required | Description |
|----------|----------|-------------|
| `GEMINI_API_KEY` | Yes | Google Gemini API key |
| `GEMINI_MODEL` | No | Model override (default `gemini-3.5-flash-lite`) |
| `CORS_ORIGINS` | No | Comma-separated allowed frontend origins |

Set `CORS_ORIGINS` to your deployed frontend origin (e.g. `https://vidnotes.example.com`).

### Security notes

- `backend/.env` contains the Gemini API key — **never commit it**.
- The `/api/byok/validate` endpoint lets callers supply a key per request; keys are never logged or stored server-side.
- Keep `GEMINI_API_KEY` out of client-side code and out of the frontend `.env`.

## 2. Frontend deployment

From the repo root:

```bash
# 1. Install dependencies
npm install
# 2. Create frontend env (optional; VITE_BACKEND_URL defaults to localhost)
cp .env.example .env
# 3. Edit .env to point VITE_BACKEND_URL at your deployed backend
# 4. Build
npm run build
```

Output: `dist/` — deploy this folder to any static host (Vercel, Netlify, GitHub Pages, S3+CloudFront, etc.).

### Frontend environment variables (root `.env`)

| Variable | Required | Description |
|----------|----------|-------------|
| `VITE_BACKEND_URL` | No | Backend API base URL (default `http://localhost:8000`) |

## 3. Chrome Extension

The extension (`extension/`) is client-side only and loads unpacked. Point it at your deployed frontend via **Web app URL settings** in the popup. No build step or secrets are required.

See `extension/README.md` for local install instructions.

## 4. Pre-deployment checklist

- [ ] `.env` files (root and `backend/`) are **not** tracked by git (check `.gitignore`).
- [ ] `GEMINI_API_KEY` is set in `backend/.env` (real key, never committed).
- [ ] `VITE_BACKEND_URL` in root `.env` points to the deployed backend.
- [ ] `CORS_ORIGINS` in `backend/.env` includes the deployed frontend origin.
- [ ] Frontend build succeeds: `npm run build`.
- [ ] Backend tests pass: run pytest from repo root (`pytest backend/tests`).
- [ ] `dist/` and `node_modules` are gitignored.

## 5. Docker (optional, community-maintained)

There is no official `Dockerfile` in this repo yet. A minimal backend image would:

```dockerfile
FROM python:3.12-slim
WORKDIR /app
COPY backend/ ./
RUN pip install -r requirements.txt
ENV GEMINI_API_KEY=... CORS_ORIGINS=...
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

Build and run with your own secret injection mechanism (never bake `GEMINI_API_KEY` into the image).

## 6. CI

No CI pipeline is configured yet. Recommended: run `npm run build`, `npm run lint`, and `pytest backend/tests` on every push.

## License

MIT