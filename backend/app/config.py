"""Environment and application configuration for VidNotes AI backend."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

try:
    from dotenv import load_dotenv
except ImportError:  # pragma: no cover
    load_dotenv = None

DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite"


def _load_backend_env() -> None:
    if load_dotenv is not None:
        backend_env = Path(__file__).resolve().parent.parent / ".env"
        if backend_env.exists():
            # Let backend/.env override stale shell environment variables
            load_dotenv(dotenv_path=backend_env, override=True)


_load_backend_env()


@dataclass(frozen=True)
class Settings:
    gemini_model: str
    cors_origins: tuple[str, ...]
    max_transcript_chars: int


def get_settings() -> Settings:
    _load_backend_env()
    raw_origins = os.environ.get(
        "CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    )
    origins = tuple(
        origin.strip().rstrip("/")
        for origin in raw_origins.split(",")
        if origin.strip()
    )
    model = os.environ.get("GEMINI_MODEL", DEFAULT_GEMINI_MODEL).strip() or DEFAULT_GEMINI_MODEL
    return Settings(
        gemini_model=model,
        cors_origins=origins or ("http://localhost:5173",),
        max_transcript_chars=48000,
    )
