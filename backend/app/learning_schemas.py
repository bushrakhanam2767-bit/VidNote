"""Pydantic request and response schemas for VidNotes AI learning features.

This module consolidates the learning-related schemas (mind maps, flashcards,
quizzes, and chapter learning material) into a single dedicated module. The
schemas themselves are defined in ``schemas.py`` and re-exported here to avoid
duplication. All request schemas carry a ``language`` field where appropriate,
and item/response schemas carry ``timestamp`` fields where appropriate.
"""

from __future__ import annotations

from app.schemas import (
    ChapterMaterialRequest,
    ChapterMaterialResponse,
    FlashcardsRequest,
    FlashcardsResponse,
    FlashcardItem,
    MindMapNodeResponse,
    MindMapResponse,
    QuizQuestionItem,
    QuizRequest,
    QuizResponse,
)

__all__ = [
    # Mind maps
    "MindMapNodeResponse",
    "MindMapResponse",
    # Flashcards
    "FlashcardsRequest",
    "FlashcardItem",
    "FlashcardsResponse",
    # Quizzes
    "QuizRequest",
    "QuizQuestionItem",
    "QuizResponse",
    # Chapter learning material
    "ChapterMaterialRequest",
    "ChapterMaterialResponse",
]
