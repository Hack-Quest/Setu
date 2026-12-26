from unittest.mock import patch

import pytest

from ai_processing import gemini_processor as processor


@pytest.mark.parametrize("value,expected", [
    ("4500", 4500), ("", 10000), ("-1", 10000), ("60001", 10000), ("oops", 10000),
])
def test_timeout_and_retry_budget(monkeypatch, value, expected):
    monkeypatch.setenv("GEMINI_API_KEY", "dummy")
    monkeypatch.setenv("GEMINI_TIMEOUT_MS", value)
    with patch.object(processor.genai, "Client") as client:
        processor._make_client()
        options = client.call_args.kwargs["http_options"]
        assert options.timeout == expected
        assert options.retry_options.attempts == 1


def test_configured_model_and_timeout_fallback(monkeypatch, capsys):
    monkeypatch.setenv("GEMINI_MODEL", " test-model ")
    with patch.object(processor, "client") as client, patch.object(processor, "_call_groq") as groq:
        client.models.generate_content.side_effect = TimeoutError("private error details")
        assert processor.process_need_text("Demo collapse") is groq.return_value
        assert client.models.generate_content.call_args.kwargs["model"] == "test-model"
        groq.assert_called_once()
        assert "private error details" not in capsys.readouterr().out


def test_missing_key_allows_startup(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    assert processor._make_client() is None


def test_groq_only_scoring(monkeypatch):
    monkeypatch.setattr(processor, "_gemini_model", None)
    monkeypatch.setenv("GROQ_API_KEY", "dummy")
    monkeypatch.setattr(processor, "_GROQ_MODEL", "configured-model")
    with patch.object(processor.requests, "post") as post:
        post.return_value.json.return_value = {"choices": [{"message": {
            "content": '{"category":"rescue","severity":"critical","consistency":9}'
        }}]}
        result = processor.process_need_text("Building collapse at demo market")
        assert result["category"] == "rescue"
        post.assert_called_once()
        assert post.call_args.kwargs["json"]["model"] == "configured-model"
