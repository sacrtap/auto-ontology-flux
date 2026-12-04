# SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
# All rights reserved.
# SPDX-License-Identifier: Apache-2.0

"""The Settings probe and effective-configuration routes.

The probe answers 200 with ``ok: false`` for a bad endpoint on purpose: a
settings dialog has to render the upstream status, and a 5xx would be
indistinguishable from the backend itself failing. These tests pin that, the
wire shapes each kind sends, and that a saved provider's key is reused without
being echoed back.
"""

from __future__ import annotations

from typing import Any

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from auto_ontology.infra.model_settings import (
    ChatSettings,
    EmbedSettings,
    ModelConfig,
    Provider,
    RoleSettings,
)
from auto_ontology.server.model_config import router as module

_MODEL_ENV_VARS = (
    "DEFAULT_MODELS_ENDPOINT",
    "DEFAULT_MODELS_API_KEY",
    "DEFAULT_MODELS_MODEL",
    "NVIDIA_API_KEY",
    "BASE_URL",
    "MODEL_NAME",
    "REASONING_ENDPOINT",
    "REASONING_API_KEY",
    "REASONING_MODEL",
    "NON_REASONING_ENDPOINT",
    "NON_REASONING_API_KEY",
    "NON_REASONING_MODEL",
    "EMBED_ENDPOINT",
    "EMBED_API_KEY",
    "EMBED_MODEL",
    "RERANK_ENDPOINT",
    "RERANK_API_KEY",
    "RERANK_MODEL",
)


@pytest.fixture
def client() -> TestClient:
    app = FastAPI()
    app.include_router(module.router, prefix="/api")
    return TestClient(app)


@pytest.fixture
def clean_model_env(monkeypatch: pytest.MonkeyPatch) -> None:
    for name in _MODEL_ENV_VARS:
        monkeypatch.delenv(name, raising=False)


class _ProbeLog:
    """Probe requests seen, plus the answers queued for them."""

    def __init__(self) -> None:
        self.calls: list[dict[str, Any]] = []
        self.answers: list[httpx.Response | Exception] = []


@pytest.fixture
def probe_post(monkeypatch: pytest.MonkeyPatch) -> _ProbeLog:
    """Record probe requests and answer them with a canned response."""
    log = _ProbeLog()

    def fake_post(
        url: str, *, json: Any, headers: dict[str, str], timeout: float
    ) -> httpx.Response:
        log.calls.append(
            {"url": url, "json": json, "headers": headers, "timeout": timeout}
        )
        answer = log.answers.pop(0)
        if isinstance(answer, Exception):
            raise answer
        return answer

    monkeypatch.setattr(module, "_probe_post", fake_post)
    return log


def _response(
    status: int, payload: Any, url: str = "http://probe/test"
) -> httpx.Response:
    return httpx.Response(status, json=payload, request=httpx.Request("POST", url))


def _post_test(client: TestClient, body: dict[str, Any]) -> dict[str, Any]:
    response = client.post("/api/configurations/models/test", json=body)
    assert response.status_code == 200
    return response.json()


def test_chat_probe_sends_the_production_request_shape(
    client: TestClient, probe_post: list[dict[str, Any]]
) -> None:
    probe_post.answers.append(
        _response(200, {"choices": [{"message": {"content": ""}}]})
    )

    result = _post_test(
        client,
        {
            "kind": "chat",
            "provider": {
                "base_url": "https://nim.example/v1",
                "api_key": "sk-test",
                "chat": {"model": "meta/llama"},
            },
        },
    )

    assert result["ok"] is True
    assert result["status"] == 200
    assert result["dimensions"] is None
    assert result["latency_ms"] >= 0
    call = probe_post.calls[0]
    assert call["url"] == "https://nim.example/v1/chat/completions"
    assert call["json"]["model"] == "meta/llama"
    assert call["json"]["max_tokens"] == 1
    assert call["headers"]["Authorization"] == "Bearer sk-test"


def test_chat_probe_reports_an_upstream_rejection(
    client: TestClient, probe_post: list[dict[str, Any]]
) -> None:
    probe_post.answers.append(_response(401, {"detail": "invalid api key"}))

    result = _post_test(
        client,
        {
            "kind": "chat",
            "provider": {"base_url": "https://nim.example/v1", "chat": {"model": "m"}},
        },
    )

    assert result["ok"] is False
    assert result["status"] == 401
    assert "invalid api key" in result["error"]
    assert result["dimensions"] is None


def test_chat_probe_reports_a_transport_failure(
    client: TestClient, probe_post: list[dict[str, Any]]
) -> None:
    probe_post.answers.append(httpx.ConnectError("connection refused"))

    result = _post_test(
        client,
        {
            "kind": "chat",
            "provider": {"base_url": "https://nim.example/v1", "chat": {"model": "m"}},
        },
    )

    assert result["ok"] is False
    assert result["status"] is None
    assert "ConnectError" in result["error"]


def test_embed_probe_reports_dimensions_and_does_not_double_the_path(
    client: TestClient, probe_post: list[dict[str, Any]]
) -> None:
    probe_post.answers.append(
        _response(200, {"data": [{"index": 0, "embedding": [0.0] * 1024}]})
    )

    result = _post_test(
        client,
        {
            "kind": "embed",
            "provider": {
                "base_url": "https://nim.example/v1/embeddings",
                "embed": {"model": "nvidia/embed"},
            },
        },
    )

    assert result["ok"] is True
    assert result["dimensions"] == 1024
    call = probe_post.calls[0]
    assert call["url"] == "https://nim.example/v1/embeddings"
    assert call["json"]["input"] == ["ping"]
    assert call["json"]["input_type"] == "query"
    assert call["json"]["truncate"] == "END"


def test_embed_probe_reports_a_missing_vector(
    client: TestClient, probe_post: list[dict[str, Any]]
) -> None:
    probe_post.answers.append(_response(200, {"data": []}))

    result = _post_test(
        client,
        {
            "kind": "embed",
            "provider": {"base_url": "https://nim.example/v1", "embed": {"model": "m"}},
        },
    )

    assert result["ok"] is False
    assert "no embedding vector" in result["error"]


def test_rerank_probe_forwards_the_stored_url_and_key(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    captured: dict[str, Any] = {}

    def fake_rerank(query: str, hits: list[dict[str, Any]], **kwargs: Any) -> list[Any]:
        captured.update(query=query, hits=hits, **kwargs)
        return hits

    monkeypatch.setattr(module, "rerank_hits", fake_rerank)

    result = _post_test(
        client,
        {
            "kind": "rerank",
            "provider": {
                "base_url": "https://ai.example/v1",
                "api_key": "nvapi-test",
                "rerank": {
                    "url": "https://ai.example/v1/retrieval/m/reranking",
                    "model": "m",
                    "timeout_s": 5,
                },
            },
        },
    )

    assert result["ok"] is True
    assert (
        captured["rerank_invoke_url"] == "https://ai.example/v1/retrieval/m/reranking"
    )
    assert captured["model_name"] == "m"
    assert captured["api_key"] == "nvapi-test"
    assert captured["timeout_s"] == 5
    assert len(captured["hits"]) == 2


def test_rerank_probe_reports_an_upstream_status(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    def fake_rerank(*_args: Any, **_kwargs: Any) -> list[Any]:
        request = httpx.Request("POST", "https://ai.example/v1/rankings")
        response = httpx.Response(400, text="bad payload", request=request)
        raise httpx.HTTPStatusError("bad", request=request, response=response)

    monkeypatch.setattr(module, "rerank_hits", fake_rerank)

    result = _post_test(
        client,
        {
            "kind": "rerank",
            "provider": {
                "base_url": "https://ai.example/v1",
                "rerank": {"url": "https://ai.example/v1/rankings", "model": "m"},
            },
        },
    )

    assert result["ok"] is False
    assert result["status"] == 400
    assert "bad payload" in result["error"]


def test_a_saved_provider_reuses_its_stored_key(
    client: TestClient,
    probe_post: list[dict[str, Any]],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    stored = Provider(
        id="p1",
        name="Stored",
        base_url="https://nim.example/v1",
        api_key="sk-stored",
        chat=ChatSettings(model="stored-model"),
    )
    monkeypatch.setattr(
        module, "load_model_config", lambda: ModelConfig(providers=(stored,))
    )
    probe_post.answers.append(_response(200, {"choices": [{}]}))

    result = _post_test(
        client,
        # The form omits the key when the admin did not retype it.
        {"kind": "chat", "provider_id": "p1", "provider": {"base_url": ""}},
    )

    assert result["ok"] is True
    call = probe_post.calls[0]
    assert call["headers"]["Authorization"] == "Bearer sk-stored"
    assert call["json"]["model"] == "stored-model"


def test_a_provider_without_the_requested_kind_is_reported(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    stored = Provider(
        id="p1",
        name="Embed only",
        base_url="https://nim.example/v1",
        embed=EmbedSettings(model="e"),
    )
    monkeypatch.setattr(
        module, "load_model_config", lambda: ModelConfig(providers=(stored,))
    )

    result = _post_test(client, {"kind": "chat", "provider_id": "p1"})

    assert result["ok"] is False
    assert "no chat configuration" in result["error"]


def test_effective_reports_database_environment_and_builtin(
    client: TestClient,
    clean_model_env: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    stored = Provider(
        id="p1",
        name="Stored",
        base_url="https://nim.example/v1",
        api_key="sk-stored",
        chat=ChatSettings(model="stored-model"),
    )
    assigned = RoleSettings(
        endpoint="https://nim.example/v1",
        api_key="sk-stored",
        model="stored-model",
        provider_id="p1",
    )
    monkeypatch.setattr(
        "auto_ontology.infra.model_settings.load_model_config",
        lambda: ModelConfig(providers=(stored,), roles={"REASONING": assigned}),
    )
    monkeypatch.setenv("NON_REASONING_ENDPOINT", "https://env.example/v1")
    monkeypatch.setenv("NON_REASONING_MODEL", "env-model")
    monkeypatch.setenv("NON_REASONING_API_KEY", "sk-env")

    response = client.get("/api/configurations/models/effective")
    assert response.status_code == 200
    body = response.json()

    assert body["REASONING"] == {
        "source": "database",
        "endpoint": "https://nim.example/v1",
        "model": "stored-model",
        "key_set": True,
        "provider_id": "p1",
        "kind": "chat",
    }
    assert body["NON_REASONING"]["source"] == "environment"
    assert body["NON_REASONING"]["endpoint"] == "https://env.example/v1"
    assert body["NON_REASONING"]["model"] == "env-model"
    assert body["NON_REASONING"]["provider_id"] is None
    # Nothing configured and no env key: the compiled-in default applies, and
    # there is no key to send.
    assert body["EMBED"]["source"] == "builtin"
    assert body["EMBED"]["key_set"] is False
    assert body["RERANK"]["source"] == "builtin"


def test_effective_never_returns_the_key(
    client: TestClient,
    clean_model_env: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    assigned = RoleSettings(
        endpoint="https://nim.example/v1",
        api_key="sk-secret-value",
        model="m",
        provider_id="p1",
    )
    monkeypatch.setattr(
        "auto_ontology.infra.model_settings.load_model_config",
        lambda: ModelConfig(roles={"EMBED": assigned}),
    )

    body = client.get("/api/configurations/models/effective").json()

    assert "sk-secret-value" not in str(body)


def test_routes_are_mounted_at_the_proxy_paths() -> None:
    from auto_ontology.server.__main__ import create_app

    paths = create_app().openapi()["paths"]
    assert "/api/configurations/models/test" in paths
    assert "/api/configurations/models/effective" in paths
