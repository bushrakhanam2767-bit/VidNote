from fastapi.testclient import TestClient
from backend.app.main import app
from unittest.mock import patch

client = TestClient(app)

cases = [
    ("mindmap", "/api/learning/mindmap", "generate_mindmap", {"root": {"label": "Missing id"}}, {"sourceText": "x", "language": "english"}),
    ("flashcards", "/api/learning/flashcards", "generate_flashcards", {"flashcards": [{"id": "fc-1"}]}, {"sourceText": "x", "language": "english"}),
    ("quiz", "/api/learning/quiz", "generate_quiz", {"questions": [{"id": "q-1"}]}, {"sourceText": "x", "language": "english"}),
    ("chapter", "/api/learning/chapter-material", "generate_chapter_material", {"chapter_title": "Intro"}, {"sourceText": "x", "chapterTitle": "Intro", "language": "english"}),
]
for name, url, fn, ret, payload in cases:
    try:
        with patch(f"backend.app.main.{fn}", return_value=ret):
            resp = client.post(url, json=payload)
        print(name, "->", resp.status_code, resp.text[:100])
    except Exception as e:
        print(name, "EXC", type(e).__name__, str(e)[:120])
