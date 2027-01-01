"""
Offline unit tests for learning_engine.py.
All Gemini SDK calls are mocked; no network or API key required.
"""
from __future__ import annotations

import json
import sys
import types
import unittest
from unittest.mock import MagicMock, patch

# ---------------------------------------------------------------------------
# Stub google.generativeai before the module is imported
# ---------------------------------------------------------------------------
_gai = types.ModuleType("google.generativeai")
_gai.configure = lambda **kw: None
_gai_types = types.ModuleType("google.generativeai.types")
_gai_types.GenerationConfig = dict
_gai.types = _gai_types
sys.modules.setdefault("google", types.ModuleType("google"))
sys.modules["google.generativeai"] = _gai
sys.modules["google.generativeai.types"] = _gai_types

# ---------------------------------------------------------------------------
# Now import the module under test via the package path the project uses
# ---------------------------------------------------------------------------
import importlib.util, pathlib

_ROOT = pathlib.Path(__file__).resolve().parent.parent  # backend/
sys.path.insert(0, str(_ROOT))

from app.services.learning_engine import (  # noqa: E402
    _dedup_by_key,
    _lang_instruction,
    _validate_node,
    generate_chapter_material,
    generate_flashcards,
    generate_mindmap,
    generate_quiz,
)


# ---------------------------------------------------------------------------
# Helper: mock _call_gemini_json to return a fixed payload
# ---------------------------------------------------------------------------
def _mock_call(payload: dict):
    return patch(
        "app.services.learning_engine._call_gemini_json",
        return_value=payload,
    )


# ===========================================================================
# _lang_instruction
# ===========================================================================
class TestLangInstruction(unittest.TestCase):
    def test_english_variants(self):
        for lang in ("english", "en", "English", "EN"):
            with self.subTest(lang=lang):
                result = _lang_instruction(lang)
                self.assertIn("English", result)

    def test_hindi_variants(self):
        for lang in ("hindi", "hi", "Hindi"):
            with self.subTest(lang=lang):
                result = _lang_instruction(lang)
                self.assertIn("Hindi", result)

    def test_hinglish(self):
        result = _lang_instruction("hinglish")
        self.assertIn("Hinglish", result)

    def test_unknown_language_passthrough(self):
        result = _lang_instruction("fr")
        self.assertIn("fr", result)


# ===========================================================================
# _dedup_by_key
# ===========================================================================
class TestDedupByKey(unittest.TestCase):
    def test_exact_duplicates_removed(self):
        items = [{"q": "What is X?"}, {"q": "What is X?"}, {"q": "Different"}]
        result = _dedup_by_key(items, "q")
        self.assertEqual(len(result), 2)

    def test_case_insensitive(self):
        items = [{"q": "HELLO"}, {"q": "hello"}, {"q": "world"}]
        result = _dedup_by_key(items, "q")
        self.assertEqual(len(result), 2)

    def test_preserves_first_occurrence(self):
        items = [{"q": "B"}, {"q": "A"}, {"q": "B"}]
        result = _dedup_by_key(items, "q")
        self.assertEqual([i["q"] for i in result], ["B", "A"])

    def test_empty_list(self):
        self.assertEqual(_dedup_by_key([], "q"), [])

    def test_missing_key_items_excluded(self):
        # Items with empty/missing key value are excluded (not deduplicated against each other)
        items = [{"q": ""}, {"q": "Real"}]
        result = _dedup_by_key(items, "q")
        self.assertEqual(len(result), 1)
        self.assertEqual(result[0]["q"], "Real")


# ===========================================================================
# _validate_node (mind-map node validator)
# ===========================================================================
class TestValidateNode(unittest.TestCase):
    def _node(self, **kw):
        base = {"label": "Root", "children": []}
        base.update(kw)
        return base

    def test_valid_minimal_node(self):
        result = _validate_node(self._node(), "root")
        self.assertEqual(result["label"], "Root")
        self.assertEqual(result["timestamp"], 0)
        self.assertEqual(result["children"], [])

    def test_negative_timestamp_clamped_to_zero(self):
        result = _validate_node(self._node(timestamp=-99), "x")
        self.assertEqual(result["timestamp"], 0)

    def test_float_timestamp_truncated_to_int(self):
        result = _validate_node(self._node(timestamp=3.9), "x")
        self.assertEqual(result["timestamp"], 3)
        self.assertIsInstance(result["timestamp"], int)

    def test_string_timestamp_defaults_to_zero(self):
        result = _validate_node(self._node(timestamp="bad"), "x")
        self.assertEqual(result["timestamp"], 0)

    def test_empty_label_raises(self):
        with self.assertRaises(ValueError):
            _validate_node(self._node(label="   "), "x")

    def test_non_dict_raises(self):
        with self.assertRaises(ValueError):
            _validate_node("not-a-dict", "x")

    def test_summary_absent_when_empty(self):
        result = _validate_node(self._node(summary=""), "x")
        self.assertNotIn("summary", result)

    def test_summary_present_when_non_empty(self):
        result = _validate_node(self._node(summary="  Detail  "), "x")
        self.assertEqual(result["summary"], "Detail")

    def test_child_with_empty_label_skipped(self):
        node = self._node(children=[
            {"label": "", "children": []},
            {"label": "Valid", "children": []},
        ])
        result = _validate_node(node, "p")
        self.assertEqual(len(result["children"]), 1)
        self.assertEqual(result["children"][0]["label"], "Valid")

    def test_nested_children_validated_recursively(self):
        node = self._node(children=[
            {"label": "Child", "timestamp": 10, "children": [
                {"label": "Grandchild", "timestamp": 15, "children": []}
            ]}
        ])
        result = _validate_node(node, "root")
        self.assertEqual(result["children"][0]["children"][0]["label"], "Grandchild")

    def test_id_fallback_used_when_missing(self):
        result = _validate_node({"label": "X", "children": []}, "my-fallback")
        self.assertEqual(result["id"], "my-fallback")

    def test_id_from_node_preferred(self):
        result = _validate_node({"id": "custom-id", "label": "X", "children": []}, "fallback")
        self.assertEqual(result["id"], "custom-id")


# ===========================================================================
# generate_mindmap
# ===========================================================================
class TestGenerateMindmap(unittest.TestCase):
    _VALID_PAYLOAD = {
        "root": {
            "id": "root",
            "label": "Machine Learning",
            "timestamp": 0,
            "summary": "Overview of ML",
            "children": [
                {"id": "t1", "label": "Supervised Learning", "timestamp": 30, "children": []},
                {"id": "t2", "label": "Unsupervised Learning", "timestamp": 90, "children": []},
                {"id": "t3", "label": "Reinforcement Learning", "timestamp": 150, "children": []},
            ],
        }
    }

    def test_empty_source_raises(self):
        with self.assertRaises(ValueError, msg="empty source_text should raise"):
            generate_mindmap("   ")

    def test_whitespace_only_raises(self):
        with self.assertRaises(ValueError):
            generate_mindmap("\n\t")

    def test_valid_response_returned(self):
        with _mock_call(self._VALID_PAYLOAD):
            result = generate_mindmap("Some transcript text")
        self.assertIn("root", result)
        self.assertEqual(result["root"]["label"], "Machine Learning")
        self.assertEqual(len(result["root"]["children"]), 3)

    def test_missing_root_raises(self):
        with _mock_call({"not_root": {}}):
            with self.assertRaises(ValueError, msg="missing 'root' should raise"):
                generate_mindmap("transcript")

    def test_non_dict_response_raises(self):
        with _mock_call(["list", "not", "dict"]):
            with self.assertRaises(ValueError):
                generate_mindmap("transcript")

    def test_language_param_accepted(self):
        with _mock_call(self._VALID_PAYLOAD):
            result = generate_mindmap("text", language="hindi")
        self.assertIn("root", result)

    def test_timestamps_are_non_negative_ints(self):
        payload = {
            "root": {
                "label": "Topic",
                "timestamp": -10,
                "children": [{"label": "Sub", "timestamp": 2.7, "children": []}],
            }
        }
        with _mock_call(payload):
            result = generate_mindmap("text")
        self.assertEqual(result["root"]["timestamp"], 0)
        self.assertEqual(result["root"]["children"][0]["timestamp"], 2)
        self.assertIsInstance(result["root"]["children"][0]["timestamp"], int)


# ===========================================================================
# generate_flashcards
# ===========================================================================
class TestGenerateFlashcards(unittest.TestCase):
    _VALID_PAYLOAD = {
        "flashcards": [
            {"id": "fc-1", "question": "What is overfitting?",
             "answer": "When a model memorises training data.", "chapter": "Basics", "timestamp": 45},
            {"id": "fc-2", "question": "Define precision.",
             "answer": "TP / (TP + FP)", "chapter": "Metrics", "timestamp": 120},
        ]
    }

    def test_empty_source_raises(self):
        with self.assertRaises(ValueError):
            generate_flashcards("")

    def test_valid_payload_returned(self):
        with _mock_call(self._VALID_PAYLOAD):
            result = generate_flashcards("text")
        self.assertIn("flashcards", result)
        self.assertEqual(len(result["flashcards"]), 2)

    def test_missing_flashcards_key_raises(self):
        with _mock_call({"data": []}):
            with self.assertRaises(ValueError):
                generate_flashcards("text")

    def test_duplicate_questions_removed(self):
        payload = {
            "flashcards": [
                {"question": "Same?", "answer": "A", "chapter": "X", "timestamp": 0},
                {"question": "same?", "answer": "B", "chapter": "X", "timestamp": 10},
                {"question": "Different?", "answer": "C", "chapter": "X", "timestamp": 20},
            ]
        }
        with _mock_call(payload):
            result = generate_flashcards("text")
        self.assertEqual(len(result["flashcards"]), 2)

    def test_all_invalid_cards_raises(self):
        payload = {"flashcards": [{"question": "", "answer": "", "chapter": "X", "timestamp": 0}]}
        with _mock_call(payload):
            with self.assertRaises(ValueError, msg="no valid cards should raise"):
                generate_flashcards("text")

    def test_negative_timestamp_clamped(self):
        payload = {"flashcards": [
            {"question": "Q?", "answer": "A", "chapter": "X", "timestamp": -5}
        ]}
        with _mock_call(payload):
            result = generate_flashcards("text")
        self.assertEqual(result["flashcards"][0]["timestamp"], 0)

    def test_chapter_title_fallback(self):
        payload = {"flashcards": [
            {"question": "Q?", "answer": "A", "timestamp": 10}  # no chapter field
        ]}
        with _mock_call(payload):
            result = generate_flashcards("text", chapter_title="MyChapter")
        self.assertEqual(result["flashcards"][0]["chapter"], "MyChapter")

    def test_chapter_title_general_fallback_when_none(self):
        payload = {"flashcards": [
            {"question": "Q?", "answer": "A", "timestamp": 10}
        ]}
        with _mock_call(payload):
            result = generate_flashcards("text")
        self.assertEqual(result["flashcards"][0]["chapter"], "General")

    def test_id_autogenerated_when_missing(self):
        payload = {"flashcards": [{"question": "Q?", "answer": "A", "chapter": "X", "timestamp": 0}]}
        with _mock_call(payload):
            result = generate_flashcards("text")
        self.assertTrue(result["flashcards"][0]["id"].startswith("fc-"))

    def test_hinglish_language_accepted(self):
        with _mock_call(self._VALID_PAYLOAD):
            result = generate_flashcards("text", language="hinglish")
        self.assertEqual(len(result["flashcards"]), 2)


# ===========================================================================
# generate_quiz
# ===========================================================================
class TestGenerateQuiz(unittest.TestCase):
    _VALID_PAYLOAD = {
        "questions": [
            {
                "id": "q-1",
                "question": "Which algorithm uses decision boundaries?",
                "options": ["SVM", "KNN", "Naive Bayes", "Linear Regression"],
                "correct_index": 0,
                "explanation": "SVMs find the optimal decision boundary.",
                "timestamp": 60,
            },
            {
                "id": "q-2",
                "question": "What does regularisation prevent?",
                "options": ["Underfitting", "Overfitting", "Data leakage", "Bias"],
                "correct_index": 1,
                "explanation": "Regularisation adds a penalty to prevent overfitting.",
                "timestamp": 90,
            },
        ]
    }

    def test_empty_source_raises(self):
        with self.assertRaises(ValueError):
            generate_quiz("")

    def test_valid_response(self):
        with _mock_call(self._VALID_PAYLOAD):
            result = generate_quiz("text")
        self.assertIn("questions", result)
        self.assertEqual(len(result["questions"]), 2)

    def test_missing_questions_key_raises(self):
        with _mock_call({"data": []}):
            with self.assertRaises(ValueError):
                generate_quiz("text")

    def test_duplicate_questions_removed(self):
        payload = {
            "questions": [
                {"question": "Same?", "options": ["A", "B", "C", "D"],
                 "correct_index": 0, "explanation": "E", "timestamp": 0},
                {"question": "same?", "options": ["A", "B", "C", "D"],
                 "correct_index": 1, "explanation": "E", "timestamp": 5},
                {"question": "Unique?", "options": ["A", "B", "C", "D"],
                 "correct_index": 2, "explanation": "E", "timestamp": 10},
            ]
        }
        with _mock_call(payload):
            result = generate_quiz("text")
        self.assertEqual(len(result["questions"]), 2)

    def test_question_with_wrong_option_count_skipped(self):
        payload = {
            "questions": [
                {"question": "Bad?", "options": ["A", "B"], "correct_index": 0,
                 "explanation": "E", "timestamp": 0},
                {"question": "Good?", "options": ["A", "B", "C", "D"],
                 "correct_index": 1, "explanation": "E", "timestamp": 5},
            ]
        }
        with _mock_call(payload):
            result = generate_quiz("text")
        self.assertEqual(len(result["questions"]), 1)
        self.assertEqual(result["questions"][0]["question"], "Good?")

    def test_duplicate_options_skipped(self):
        payload = {
            "questions": [
                {"question": "Q?", "options": ["A", "A", "C", "D"],
                 "correct_index": 0, "explanation": "E", "timestamp": 0},
            ]
        }
        with _mock_call(payload):
            with self.assertRaises(ValueError, msg="duplicate options should discard all, then raise"):
                generate_quiz("text")

    def test_correct_index_out_of_range_defaults_to_zero(self):
        payload = {
            "questions": [
                {"question": "Q?", "options": ["A", "B", "C", "D"],
                 "correct_index": 99, "explanation": "E", "timestamp": 0},
            ]
        }
        with _mock_call(payload):
            result = generate_quiz("text")
        self.assertEqual(result["questions"][0]["correct_index"], 0)

    def test_correct_index_float_rejected_defaults_to_zero(self):
        payload = {
            "questions": [
                {"question": "Q?", "options": ["A", "B", "C", "D"],
                 "correct_index": 1.5, "explanation": "E", "timestamp": 0},
            ]
        }
        with _mock_call(payload):
            result = generate_quiz("text")
        self.assertEqual(result["questions"][0]["correct_index"], 0)

    def test_negative_timestamp_clamped(self):
        payload = {
            "questions": [
                {"question": "Q?", "options": ["A", "B", "C", "D"],
                 "correct_index": 0, "explanation": "E", "timestamp": -30},
            ]
        }
        with _mock_call(payload):
            result = generate_quiz("text")
        self.assertEqual(result["questions"][0]["timestamp"], 0)

    def test_no_explanation_gets_fallback(self):
        payload = {
            "questions": [
                {"question": "Q?", "options": ["A", "B", "C", "D"],
                 "correct_index": 0, "explanation": "", "timestamp": 0},
            ]
        }
        with _mock_call(payload):
            result = generate_quiz("text")
        self.assertIn("timestamp", result["questions"][0]["explanation"].lower())

    def test_num_questions_clamped_low(self):
        # Requesting 1 question is clamped to 3 in the prompt; model still controls output count
        with _mock_call(self._VALID_PAYLOAD):
            result = generate_quiz("text", num_questions=1)
        self.assertIn("questions", result)

    def test_num_questions_clamped_high(self):
        with _mock_call(self._VALID_PAYLOAD):
            result = generate_quiz("text", num_questions=999)
        self.assertIn("questions", result)


# ===========================================================================
# generate_chapter_material
# ===========================================================================
class TestGenerateChapterMaterial(unittest.TestCase):
    _VALID_PAYLOAD = {
        "chapter_title": "Neural Networks",
        "start_time": 60,
        "summary": "Introduction to neural network architectures.",
        "key_concepts": ["Neurons", "Layers", "Activation Functions"],
        "flashcards": [
            {"id": "cfc-1", "question": "What is a perceptron?",
             "answer": "A single-layer neural network.", "chapter": "Neural Networks", "timestamp": 65},
        ],
    }

    def test_empty_source_raises(self):
        with self.assertRaises(ValueError):
            generate_chapter_material("", "Neural Networks")

    def test_empty_chapter_title_raises(self):
        with self.assertRaises(ValueError):
            generate_chapter_material("text", "   ")

    def test_valid_response_returned(self):
        with _mock_call(self._VALID_PAYLOAD):
            result = generate_chapter_material("text", "Neural Networks", start_time=60)
        self.assertEqual(result["chapter_title"], "Neural Networks")
        self.assertEqual(result["start_time"], 60)
        self.assertEqual(result["summary"], "Introduction to neural network architectures.")
        self.assertEqual(result["key_concepts"], ["Neurons", "Layers", "Activation Functions"])
        self.assertEqual(len(result["flashcards"]), 1)

    def test_missing_summary_raises(self):
        payload = {"chapter_title": "X", "start_time": 0, "summary": "",
                   "key_concepts": [], "flashcards": []}
        with _mock_call(payload):
            with self.assertRaises(ValueError, msg="empty summary should raise"):
                generate_chapter_material("text", "X")

    def test_flashcard_timestamp_floored_at_start_time(self):
        payload = {**self._VALID_PAYLOAD,
                   "flashcards": [
                       {"question": "Q?", "answer": "A",
                        "chapter": "Neural Networks", "timestamp": 10}  # below start_time=60
                   ]}
        with _mock_call(payload):
            result = generate_chapter_material("text", "Neural Networks", start_time=60)
        self.assertEqual(result["flashcards"][0]["timestamp"], 60)

    def test_negative_start_time_clamped_to_zero(self):
        with _mock_call(self._VALID_PAYLOAD):
            result = generate_chapter_material("text", "Neural Networks", start_time=-100)
        self.assertEqual(result["start_time"], 0)

    def test_duplicate_flashcard_questions_removed(self):
        payload = {**self._VALID_PAYLOAD,
                   "flashcards": [
                       {"question": "Same?", "answer": "A", "chapter": "X", "timestamp": 60},
                       {"question": "SAME?", "answer": "B", "chapter": "X", "timestamp": 70},
                       {"question": "Unique?", "answer": "C", "chapter": "X", "timestamp": 80},
                   ]}
        with _mock_call(payload):
            result = generate_chapter_material("text", "Neural Networks", start_time=60)
        self.assertEqual(len(result["flashcards"]), 2)

    def test_key_concepts_empty_strings_filtered(self):
        payload = {**self._VALID_PAYLOAD, "key_concepts": ["", "  ", "Valid"]}
        with _mock_call(payload):
            result = generate_chapter_material("text", "Neural Networks")
        self.assertEqual(result["key_concepts"], ["Valid"])

    def test_non_dict_flashcard_entries_skipped(self):
        payload = {**self._VALID_PAYLOAD,
                   "flashcards": ["not-a-dict", {"question": "Q?", "answer": "A",
                                                   "chapter": "X", "timestamp": 60}]}
        with _mock_call(payload):
            result = generate_chapter_material("text", "Neural Networks", start_time=60)
        self.assertEqual(len(result["flashcards"]), 1)

    def test_chapter_title_always_overrides_model_chapter_field(self):
        payload = {**self._VALID_PAYLOAD,
                   "flashcards": [{"question": "Q?", "answer": "A",
                                   "chapter": "WRONG", "timestamp": 60}]}
        with _mock_call(payload):
            result = generate_chapter_material("text", "Neural Networks", start_time=60)
        self.assertEqual(result["flashcards"][0]["chapter"], "Neural Networks")

    def test_hinglish_accepted(self):
        with _mock_call(self._VALID_PAYLOAD):
            result = generate_chapter_material("text", "Neural Networks",
                                               start_time=60, language="hinglish")
        self.assertIn("summary", result)


# ===========================================================================
# EnvironmentError propagation (missing API key)
# ===========================================================================
class TestApiKeyPropagation(unittest.TestCase):
    def test_mindmap_raises_environment_error_on_missing_key(self):
        with patch("app.services.learning_engine._call_gemini_json",
                   side_effect=EnvironmentError("GEMINI_API_KEY not set")):
            with self.assertRaises(EnvironmentError):
                generate_mindmap("text")

    def test_flashcards_raises_environment_error_on_missing_key(self):
        with patch("app.services.learning_engine._call_gemini_json",
                   side_effect=EnvironmentError("GEMINI_API_KEY not set")):
            with self.assertRaises(EnvironmentError):
                generate_flashcards("text")

    def test_quiz_raises_environment_error_on_missing_key(self):
        with patch("app.services.learning_engine._call_gemini_json",
                   side_effect=EnvironmentError("GEMINI_API_KEY not set")):
            with self.assertRaises(EnvironmentError):
                generate_quiz("text")

    def test_chapter_material_raises_environment_error_on_missing_key(self):
        with patch("app.services.learning_engine._call_gemini_json",
                   side_effect=EnvironmentError("GEMINI_API_KEY not set")):
            with self.assertRaises(EnvironmentError):
                generate_chapter_material("text", "Chapter")


if __name__ == "__main__":
    unittest.main(verbosity=2)
