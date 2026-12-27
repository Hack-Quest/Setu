"""
ai_processing/test_ai_processing.py
==================================
Unit tests for strict prompt schema and robust processor behavior.

These tests are fully offline and use mocks for all provider interactions.
"""

import json
import os
import sys
from unittest.mock import patch

import pytest


ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from ai_processing import classifier


def _as_json(category: str = "supplies", severity: str = "medium", consistency: int = 7) -> str:
    """Return strict JSON string that matches the processor output contract."""
    return json.dumps(
        {
            "category": category,
            "severity": severity,
            "consistency": consistency,
        }
    )


class TestPrompts:
    """Prompt-level assertions to prevent schema and category drift."""

    def test_valid_categories_are_strict(self):
        from ai_processing.prompts import VALID_CATEGORIES

        assert VALID_CATEGORIES == ["medical", "rescue", "supplies", "logistics", "other"]

    def test_valid_severities_are_five_levels(self):
        from ai_processing.prompts import VALID_SEVERITIES

        assert VALID_SEVERITIES == ["low", "medium", "high", "very high", "critical"]

    def test_prompt_requires_exact_three_json_keys(self):
        from ai_processing.prompts import build_prompt

        prompt = build_prompt("Driver is needed to transport supplies at old age home")
        assert "exactly 3 keys" in prompt.lower()
        assert "category" in prompt
        assert "severity" in prompt
        assert "consistency" in prompt

    def test_prompt_contains_driver_logistics_guardrail(self):
        from ai_processing.prompts import build_prompt

        prompt = build_prompt("driver needed")
        assert "driver needed" in prompt.lower()
        assert "must be logistics" in prompt.lower()


@pytest.fixture
def groq(monkeypatch):
    """Fake Groq's HTTP reply. Set groq.reply to the model's text."""
    monkeypatch.setenv("GROQ_API_KEY", "dummy")
    with patch.object(classifier.requests, "post") as post:
        def reply(text):
            post.return_value.json.return_value = {"choices": [{"message": {"content": text}}]}
        post.reply = reply
        yield post


class TestClassifier:
    """Parsing, validation and safe behaviour when Groq fails."""

    def test_successful_parse_returns_exactly_three_keys(self, groq):
        groq.reply(_as_json("medical", "high", 8))
        result = classifier.process_need_text("Multiple injuries after bus accident")
        assert result == {"category": "medical", "severity": "high", "consistency": 8}

    def test_configured_model_is_sent(self, groq, monkeypatch):
        monkeypatch.setattr(classifier, "_GROQ_MODEL", "configured-model")
        groq.reply(_as_json())
        classifier.process_need_text("Need food and drinking water")
        assert groq.call_args.kwargs["json"]["model"] == "configured-model"

    def test_markdown_wrapped_json_is_safely_parsed(self, groq):
        groq.reply("```json\n" + _as_json("supplies", "medium", 6) + "\n```")
        result = classifier.process_need_text("Need food and drinking water")
        assert result == {"category": "supplies", "severity": "medium", "consistency": 6}

    def test_invalid_category_is_normalized_to_other(self, groq):
        groq.reply(_as_json("transportation"))
        assert classifier.process_need_text("Need transport coordination")["category"] == "other"

    def test_invalid_severity_is_normalized_to_medium(self, groq):
        groq.reply(_as_json("logistics", "urgent"))
        assert classifier.process_need_text("Driver required")["severity"] == "medium"

    @pytest.mark.parametrize("severity", ["low", "medium", "high", "very high", "critical"])
    def test_every_severity_level_is_kept(self, groq, severity):
        groq.reply(_as_json("supplies", severity))
        assert classifier.process_need_text("Test severity")["severity"] == severity

    @pytest.mark.parametrize("given, expected", [(99, 10), (-8, 1)])
    def test_consistency_is_clamped_to_1_to_10(self, groq, given, expected):
        groq.reply(_as_json("rescue", "critical", given))
        assert classifier.process_need_text("People trapped in debris")["consistency"] == expected

    def test_failure_returns_safe_defaults_without_leaking_details(self, groq, capsys):
        groq.side_effect = TimeoutError("private error details")
        result = classifier.process_need_text("Unknown emergency")
        assert result == {"category": "other", "severity": "medium", "consistency": 5}
        assert "private error details" not in capsys.readouterr().out

    def test_missing_key_returns_safe_defaults(self, groq, monkeypatch):
        monkeypatch.delenv("GROQ_API_KEY")
        assert classifier.process_need_text("Unknown emergency") == classifier._SAFE_DEFAULT_RESULT
        groq.assert_not_called()

    def test_empty_input_returns_safe_defaults_with_error(self):
        result = classifier.process_need_text("")
        assert result["category"] == "other" and result["error"] == "empty input"
