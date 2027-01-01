# VidNotes AI

**VidNotes AI** is a full-stack YouTube learning companion that turns video transcripts into structured study notes. It extracts YouTube video captions (without downloading video), generates AI-powered notes with Gemini, and supports flashcards, quizzes, mind maps, chapter material, visual insights, video chat, library-wide chat, claim checking, playlist-to-course, and offline study tools — plus a Manifest V3 Chrome extension to send videos straight from YouTube.

> Built with **React + TypeScript + Vite** (frontend), **FastAPI** (backend), and **Google Gemini** (AI).

## Features

- **Video-to-Notes** — Extract a YouTube transcript and generate structured notes (summary, chapters, key points) with Gemini.
- **AI Study Tools** — Flashcards, quizzes, mind maps, chapter material, visual insights, and claim checking.
- **Chat** — Chat with any video (transcript-grounded Q&A) and library-wide chat across your saved videos.
- **Playlist-to-Course** — Convert a YouTube playlist into structured course notes.
- **Offline Support** — Offline cache and study-plan storage for notes without a connection.
- **Public Notes** — Share and view public notes.
- **Teacher Mode** — Teacher workspace for managing video curricula.
- **Chrome Extension** — Manifest V3 extension that detects the current YouTube video and sends it to VidNotes AI.
- **BYOK** — Bring-your-own-Gemini-key option validated per request, never stored server-side.

## Screenshots

| Home | Notes | Library |
|------|-------|---------|
| ![Home](./src/assets/hero.png) | Notes view | Library view |

> Add screenshots under `docs/screenshots/` and reference them here as the project evolves.

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS |
| Backend | FastAPI, Pydantic, Uvicorn, python-dotenv |
| AI | Google Gemini (gemini-3.5-flash-lite) |
| Transcripts | youtube-transcript-api |
| Browser Extension | Manifest V3 (activeTab, storage, scripting) |
| Testing | Pytest (backend), Vite build (frontend) |
| Linting | oxlint |


## Architecture

```
VidNotes AI
├── frontend/ (React + TypeScript + Vite, src/)
│   ├── pages/          Home, Library, Notes, Settings
│   ├── components/     Video input, notes, flashcards, quiz, mindmap, chat, ...
│   ├── lib/            api.ts, learningApi.ts, keyStore.ts, offlineCache.ts, ...
│   └── hooks/          Offline status, study plan, ...
├── backend/ (FastAPI, backend/app/)
│   ├── main.py         API routes (process, learning, chat, playlist, library, claims, BYOK)
│   ├── config.py       Settings (GEMINI_API_KEY, CORS, model) loaded from backend/.env
│   ├── schemas.py      Pydantic request/response models
│   └── services/       ai_notes, youtube_transcript, learning_engine, claim_checker,
│   │                   library_chat, video_chat, visual_insights
│   └── tests/          Pytest suite (test_api.py + extended service tests)
└── extension/ (Chrome Manifest V3)
    ├── manifest.json
    ├── popup.{html,css,js}   Popup UI + app-URL settings
    ├── content.js            Frame capture + video info
    └── youtube-utils.js      YouTube URL validation & extraction
```

**Data flow:** Frontend calls FastAPI backend → backend fetches YouTube transcript → Gemini generates notes → frontend renders. Extension sends a video URL to the frontend via `window.postMessage` / direct navigation.

## Repository Structure

```
VidNote/
├── README.md                 # This file
├── DEPLOYMENT.md             # Deployment guide
├── .env.example              # Frontend environment variables (example)
├── .gitignore                # Git ignore rules
├── index.html                # Vite entry HTML
├── package.json              # Frontend scripts & dependencies
├── tsconfig.json             # TypeScript config
├── vite.config.ts            # Vite config
├── .oxlintrc.json            # Oxlint config
├── public/                   # Static assets
├── src/                      # Frontend source (React + TS)
├── backend/                  # FastAPI backend
│   ├── .env.example          # Backend env vars (example)
│   ├── requirements.txt      # Python dependencies
│   ├── app/                  # Application code
│   │   ├── main.py           # FastAPI app & routes
│   │   ├── config.py         # Settings loader
│   │   ├── schemas.py        # Pydantic models
│   │   └── services/         # Business logic services
│   └── tests/                # Pytest test suite
├── extension/                # Chrome Extension (Manifest V3)
│   ├── manifest.json
│   ├── popup.{html,css,js}
│   ├── content.js
│   └── youtube-utils.js
└── dist/                     # Frontend build output (gitignored)
```

> ⚠️ **Security:** `.env` files (containing real API keys) are gitignored and must never be committed. Only `.env.example` files are tracked.

## Setup

### Prerequisites

- Node.js >= 18 and npm
- Python >= 3.10
- A Google Gemini API key ([Google AI Studio](https://makersuite.google.com/app/apikey))

### 1. Clone the repository

```bash
git clone https://github.com/bushrakhanam2767-bit/VidNote.git
cd VidNote
```

### 2. Backend setup

```bash
cd backend
cp .env.example .env
# Edit backend/.env and set your GEMINI_API_KEY (and other values)
python -m venv .venv
# Windows:
.\.venv\Scripts\Activate.ps1
# macOS/Linux:
source .venv/bin/activate
pip install -r requirements.txt
python -m uvicorn app.main:app --reload --port 8000
```

The backend runs at `http://localhost:8000`. Health check: `http://localhost:8000/health`.

### 3. Frontend setup

```bash
cd ..                    # back to repo root
cp .env.example .env     # (optional; VITE_BACKEND_URL defaults to localhost)
npm install
npm run dev              # http://localhost:5173
```

### 4. Chrome Extension setup

1. Start the frontend (and backend for AI generation).
2. Open `chrome://extensions` (Chrome/Edge/Brave) → enable **Developer mode**.
3. Click **Load unpacked** and select the `extension/` folder.
4. Pin the extension to your toolbar.
5. Open a YouTube video, click the extension icon, and click **Send to VidNotes AI**.

See `extension/README.md` for full extension documentation.

## Environment Variables

### Frontend (root `.env`)

| Variable | Example | Required | Description |
|----------|---------|----------|-------------|
| `VITE_BACKEND_URL` | `http://localhost:8000` | No | Backend API base URL |

### Backend (`backend/.env`)

| Variable | Example | Required | Description |
|----------|---------|----------|-------------|
| `GEMINI_API_KEY` | `your_key_here` | **Yes** | Google Gemini API key |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | No | Gemini model override |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | No | Allowed frontend origins |

Copy `.env.example` → `.env` for each, then fill in real values. **Never commit `.env`.**

## Usage

1. Start backend (`uvicorn app.main:app --reload --port 8000` from `backend/`).
2. Start frontend (`npm run dev` from repo root).
3. Open `http://localhost:5173`, paste a YouTube URL, choose language/note style, and click **Generate Notes**.
4. Use the Chrome extension to send a video directly from YouTube.
5. Explore flashcards, quizzes, mind maps, chapter material, visual insights, video chat, library chat, and claim checking from the notes view.

## Deployment

See [`DEPLOYMENT.md`](DEPLOYMENT.md) for backend (FastAPI/UVicorn) and frontend (Vite build) deployment instructions, including environment variable requirements and Docker notes.

## License

MIT
