# SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
# All rights reserved.
# SPDX-License-Identifier: Apache-2.0

"""Tests for the database-backed model configuration reader."""

from __future__ import annotations

import json
import logging
from typing import Any

import pytest

from auto_ontology.infra import model_settings
from auto_ontology.infra.model_settings import (
    ModelConfig,
    RoleSettings,
    get_role_settings,
    invalidate_model_config,
    load_model_config,
    role_source,
)
from auto_ontology.utils import model_config

_ROLE_ENV = (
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
    "DEFAULT_MODELS_ENDPOINT",
    "DEFAULT_MODELS_API_KEY",
    "DEFAULT_MODELS_MODEL",
    "NVIDIA_API_KEY",
    "BASE_URL",
    "MODEL_NAME",
    "MODEL_CONFIG_CACHE_TTL_S",
)


class _Cursor:
    def __init__(self, row: tuple[Any, ...] | None) -> None:
        self.row = row
        self.executed: list[tuple[str, object]] = []

    def execute(self, sql: str, params: object = None) -> None:
        self.executed.append((sql, params))

    def fetchone(self) -> tuple[Any, ...] | None:
        return self.row

    def __enter__(self) -> "_Cursor":
        return self

    def __exit__(self, *args: object) -> None:
        return None


class _Connection:
    def __init__(self, cursor: _Cursor) -> None:
        self._cursor = cursor

    def cursor(self) -> _Cursor:
        return self._cursor

    def __enter__(self) -> "_Connection":
        return self

    def __exit__(self, *args: object) -> None:
        return None


def _patch_source(monkeypatch: pytest.MonkeyPatch) -> dict[str, Any]:
    """Serve whatever row ``state["row"]`` holds on the next connect.

    Returns the mutable state so a test can rewrite the "database" between
    calls.
    """
    state: dict[str, Any] = {"row": None, "calls": [], "cursors": []}

    def connect(*args: object, **kwargs: object) -> _Connection:
        cursor = _Cursor(state["row"])
        state["calls"].append((args, kwargs))
        state["cursors"].append(cursor)
        return _Connection(cursor)

    monkeypatch.setattr(model_settings.psycopg, "connect", connect)
    return state


@pytest.fixture(autouse=True)
def clean(monkeypatch: pytest.MonkeyPatch) -> Any:
    """No DB unless a test writes one, no env, no cache from another test."""
    for name in _ROLE_ENV:
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("POSTGRES_USER", "test")
    monkeypatch.setenv("POSTGRES_PASSWORD", "test")
    invalidate_model_config()
    state = _patch_source(monkeypatch)
    yield state
    invalidate_model_config()


def _provider(**overrides: Any) -> dict[str, Any]:
    provider: dict[str, Any] = {
        "id": "p_db",
        "name": "Database provider",
        "base_url": "https://integrate.api.nvidia.com/v1",
        "api_key": "nvapi-db",
        "chat": {
            "model": "nvidia/db-chat-model",
            "api_style": None,
            "temperature": None,
            "max_tokens": None,
            "timeout_s": None,
        },
        "embed": {
            "model": "nvidia/db-embed-model",
            "dimensions": 2048,
            "batch_size": None,
            "max_concurrent": None,
            "timeout_s": None,
        },
        "rerank": {
            "url": "https://ai.api.nvidia.com/v1/retrieval/nvidia/rerank/reranking",
            "model": "nvidia/db-rerank-model",
            "timeout_s": None,
        },
    }
    provider.update(overrides)
    return provider


def _config(**overrides: Any) -> dict[str, Any]:
    config: dict[str, Any] = {
        "version": 1,
        "providers": [_provider()],
        "roles": {
            "REASONING": {"provider_id": "p_db", "kind": "chat"},
            "NON_REASONING": None,
            "EMBED": {"provider_id": "p_db", "kind": "embed"},
            "RERANK": {"provider_id": "p_db", "kind": "rerank"},
        },
    }
    config.update(overrides)
    return config


def _row(config: object) -> tuple[str]:
    return (json.dumps(config),)


def test_the_stored_row_is_read_from_the_frontend_configurations_table(
    clean: dict[str, Any], monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("POSTGRES_USER", "u")
    monkeypatch.setenv("POSTGRES_PASSWORD", "p")
    clean["row"] = _row(_config())

    load_model_config()

    _args, kwargs = clean["calls"][0]
    assert kwargs["connect_timeout"] == 3
    sql, params = clean["cursors"][0].executed[0]
    assert "frontend.configurations" in sql
    assert params == ("model_config",)


def test_a_database_assignment_wins_over_every_environment_level(
    clean: dict[str, Any], monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("REASONING_MODEL", "role-model")
    monkeypatch.setenv("DEFAULT_MODELS_MODEL", "default-model")
    monkeypatch.setenv("MODEL_NAME", "legacy-model")
    clean["row"] = _row(_config())

    assert model_config.resolve("REASONING", "MODEL") == "nvidia/db-chat-model"
    assert model_config.resolve("REASONING", "ENDPOINT") == (
        "https://integrate.api.nvidia.com/v1"
    )
    assert model_config.resolve("REASONING", "API_KEY") == "nvapi-db"


def test_an_assigned_empty_key_is_authoritative(
    clean: dict[str, Any], monkeypatch: pytest.MonkeyPatch
) -> None:
    """A keyless self-hosted NIM must not inherit the environment's key."""
    monkeypatch.setenv("REASONING_API_KEY", "nvapi-env")
    clean["row"] = _row(_config(providers=[_provider(api_key="")]))

    assert model_config.resolve("REASONING", "API_KEY") == ""


def test_role_env_beats_the_shared_default_and_legacy_names(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("REASONING_MODEL", "role-model")
    monkeypatch.setenv("DEFAULT_MODELS_MODEL", "default-model")
    monkeypatch.setenv("MODEL_NAME", "legacy-model")

    assert model_config.resolve("REASONING", "MODEL") == "role-model"


def test_the_shared_default_beats_legacy_names(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("DEFAULT_MODELS_MODEL", "default-model")
    monkeypatch.setenv("MODEL_NAME", "legacy-model")

    assert model_config.resolve("REASONING", "MODEL") == "default-model"


def test_legacy_names_still_resolve_when_nothing_else_is_set(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("MODEL_NAME", "legacy-model")

    assert model_config.resolve("REASONING", "MODEL") == "legacy-model"


def test_built_in_defaults_remain_the_last_resort() -> None:
    assert model_config.resolve("REASONING", "MODEL") == (
        "azure/anthropic/claude-opus-5-5"
    )


def test_malformed_json_means_no_database_layer(
    clean: dict[str, Any], caplog: pytest.LogCaptureFixture
) -> None:
    clean["row"] = ("{not json",)

    with caplog.at_level(logging.WARNING):
        assert get_role_settings("REASONING") is None
        assert get_role_settings("REASONING") is None

    assert load_model_config() == ModelConfig()
    assert sum("malformed" in r.message for r in caplog.records) == 1


def test_a_wrong_version_means_no_database_layer(clean: dict[str, Any]) -> None:
    clean["row"] = _row(_config(version=2))

    assert get_role_settings("REASONING") is None


def test_an_unreadable_database_means_no_database_layer(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def broken(*args: object, **kwargs: object) -> None:
        raise ConnectionError("postgres is down")

    monkeypatch.setattr(model_settings.psycopg, "connect", broken)

    assert load_model_config() == ModelConfig()
    assert model_config.resolve("REASONING", "MODEL") == (
        "azure/anthropic/claude-opus-5-5"
    )


def test_an_unknown_provider_is_an_unassigned_role(clean: dict[str, Any]) -> None:
    config = _config()
    config["roles"]["REASONING"] = {"provider_id": "p_missing", "kind": "chat"}
    clean["row"] = _row(config)

    assert get_role_settings("REASONING") is None


def test_a_kind_mismatch_is_an_unassigned_role(clean: dict[str, Any]) -> None:
    config = _config()
    config["roles"]["REASONING"] = {"provider_id": "p_db", "kind": "embed"}
    config["roles"]["EMBED"] = {"provider_id": "p_db", "kind": "chat"}
    clean["row"] = _row(config)

    assert get_role_settings("REASONING") is None
    assert get_role_settings("EMBED") is None


def test_role_settings_map_each_kind(clean: dict[str, Any]) -> None:
    provider = _provider(
        chat={
            "model": "chat-model",
            "api_style": "openai",
            "temperature": 0.25,
            "max_tokens": 1234,
            "timeout_s": 45.0,
        },
        embed={
            "model": "embed-model",
            "dimensions": 2048,
            "batch_size": 8,
            "max_concurrent": 4,
            "timeout_s": 300.0,
        },
        rerank={
            "url": "https://rerank.example/v1/reranking",
            "model": "rerank-model",
            "timeout_s": 12.0,
        },
    )
    clean["row"] = _row(_config(providers=[provider]))

    assert get_role_settings("REASONING") == RoleSettings(
        endpoint="https://integrate.api.nvidia.com/v1",
        api_key="nvapi-db",
        model="chat-model",
        provider_id="p_db",
        api_style="openai",
        temperature=0.25,
        max_tokens=1234,
        timeout_s=45.0,
    )
    assert get_role_settings("EMBED") == RoleSettings(
        endpoint="https://integrate.api.nvidia.com/v1",
        api_key="nvapi-db",
        model="embed-model",
        provider_id="p_db",
        timeout_s=300.0,
        batch_size=8,
        max_concurrent=4,
    )
    assert get_role_settings("RERANK") == RoleSettings(
        endpoint="https://rerank.example/v1/reranking",
        api_key="nvapi-db",
        model="rerank-model",
        provider_id="p_db",
        timeout_s=12.0,
    )


def test_the_cache_expires_on_the_ttl(
    clean: dict[str, Any], monkeypatch: pytest.MonkeyPatch
) -> None:
    now = [100.0]
    monkeypatch.setattr(model_settings, "_clock", lambda: now[0])
    clean["row"] = _row(_config())

    assert get_role_settings("REASONING").model == "nvidia/db-chat-model"

    rewritten = _config(providers=[_provider(chat={"model": "rewritten"})])
    clean["row"] = _row(rewritten)
    now[0] = 104.9
    assert get_role_settings("REASONING").model == "nvidia/db-chat-model"

    now[0] = 105.0
    assert get_role_settings("REASONING").model == "rewritten"


def test_invalidation_makes_a_rewrite_visible_immediately(
    clean: dict[str, Any],
) -> None:
    clean["row"] = _row(_config())
    assert get_role_settings("REASONING").model == "nvidia/db-chat-model"

    rewritten = _config(providers=[_provider(chat={"model": "rewritten"})])
    clean["row"] = _row(rewritten)
    assert get_role_settings("REASONING").model == "nvidia/db-chat-model"

    invalidate_model_config()
    assert get_role_settings("REASONING").model == "rewritten"


def test_a_missing_row_leaves_every_role_unassigned(clean: dict[str, Any]) -> None:
    assert load_model_config() == ModelConfig()
    for role in ("REASONING", "NON_REASONING", "EMBED", "RERANK"):
        assert get_role_settings(role) is None


def test_role_source_reports_database_then_environment_then_builtin(
    clean: dict[str, Any], monkeypatch: pytest.MonkeyPatch
) -> None:
    assert role_source("REASONING") == "builtin"

    monkeypatch.setenv("REASONING_MODEL", "role-model")
    assert role_source("REASONING") == "environment"

    clean["row"] = _row(_config())
    invalidate_model_config()
    assert role_source("REASONING") == "database"


def test_get_embed_params_picks_up_a_rewrite_after_invalidation(
    clean: dict[str, Any],
) -> None:
    from auto_ontology.utils.embedding import get_embed_params

    provider = _provider(
        embed={
            "model": "first-embed-model",
            "dimensions": 2048,
            "batch_size": 8,
            "max_concurrent": 4,
            "timeout_s": 300.0,
        }
    )
    clean["row"] = _row(_config(providers=[provider]))
    assert get_embed_params().model_name == "first-embed-model"
    assert get_embed_params().inference_batch_size == 8

    provider["embed"]["model"] = "second-embed-model"
    clean["row"] = _row(_config(providers=[provider]))
    invalidate_model_config()

    params = get_embed_params()
    assert params.model_name == "second-embed-model"
    assert params.nim_http_max_concurrent == 4
    assert params.request_timeout_s == 300.0


def test_get_llm_client_receives_the_database_assignment(
    clean: dict[str, Any], monkeypatch: pytest.MonkeyPatch
) -> None:
    from auto_ontology.utils import llm_invoke

    clean["row"] = _row(
        _config(
            providers=[
                _provider(
                    chat={
                        "model": "db-chat-model",
                        "api_style": "nvidia",
                        "temperature": 0.5,
                        "max_tokens": 1024,
                        "timeout_s": 45.0,
                    }
                )
            ]
        )
    )
    captured: dict[str, Any] = {}
    monkeypatch.setattr(
        llm_invoke,
        "_build_client",
        lambda **kwargs: captured.update(kwargs) or object(),
    )

    llm_invoke.get_llm_client()

    assert captured["model"] == "db-chat-model"
    assert captured["base_url"] == "https://integrate.api.nvidia.com/v1"
    assert captured["api_key"] == "nvapi-db"
    assert captured["api_style"] == "nvidia"
    assert captured["provider_temperature"] == 0.5
    assert captured["max_tokens"] == 1024
    assert captured["timeout_s"] == 45.0


def test_the_ttl_can_be_overridden_from_the_environment(
    clean: dict[str, Any], monkeypatch: pytest.MonkeyPatch
) -> None:
    now = [0.0]
    monkeypatch.setattr(model_settings, "_clock", lambda: now[0])
    monkeypatch.setenv("MODEL_CONFIG_CACHE_TTL_S", "1.5")
    clean["row"] = _row(_config())

    assert get_role_settings("REASONING").model == "nvidia/db-chat-model"

    rewritten = _config(providers=[_provider(chat={"model": "rewritten"})])
    clean["row"] = _row(rewritten)
    now[0] = 1.49
    assert get_role_settings("REASONING").model == "nvidia/db-chat-model"

    now[0] = 1.5
    assert get_role_settings("REASONING").model == "rewritten"
