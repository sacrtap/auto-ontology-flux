# SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
# All rights reserved.
# SPDX-License-Identifier: Apache-2.0

"""Database-backed model configuration for the four model roles.

Admins edit this configuration in the frontend, which stores it as one JSON
row in ``frontend.configurations`` under the key ``model_config``. Python
services read that row directly so a role can point at a provider without a
frontend round-trip.

The reader is deliberately total: an absent row, an unreachable database,
malformed JSON, an unknown provider, or an assignment whose kind does not
match the role all resolve to "no database layer", and the env/built-in chain
in :mod:`auto_ontology.utils.model_config` applies. Nothing here raises into
a caller.

Reads are cached for a few seconds. The hit path is one lock acquisition and
one deadline comparison -- this function is reached from per-row ingest loops,
so it must not allocate or reconnect there.
"""

from __future__ import annotations

import json
import logging
import os
import threading
import time
from dataclasses import dataclass, field
from typing import Literal

import psycopg

from auto_ontology.infra.postgres import FRONTEND_SCHEMA, get_postgres_connection_string

logger = logging.getLogger(__name__)

#: Row key in ``frontend.configurations``.
MODEL_CONFIG_KEY = "model_config"

#: Role -> the kind block a provider must expose to be assigned to that role.
KIND_BY_ROLE: dict[str, str] = {
    "REASONING": "chat",
    "NON_REASONING": "chat",
    "EMBED": "embed",
    "RERANK": "rerank",
}

#: Cache lifetime in seconds; overridable so tests can shorten it without sleeping.
MODEL_CONFIG_CACHE_TTL_ENV = "MODEL_CONFIG_CACHE_TTL_S"
DEFAULT_MODEL_CONFIG_CACHE_TTL_S = 5.0

_HTTP_PREFIXES = ("http://", "https://")


@dataclass(frozen=True)
class ChatSettings:
    """One provider's ``chat`` kind block."""

    model: str
    api_style: str | None = None
    temperature: float | None = None
    max_tokens: int | None = None
    timeout_s: float | None = None


@dataclass(frozen=True)
class EmbedSettings:
    """One provider's ``embed`` kind block."""

    model: str
    dimensions: int | None = None
    batch_size: int | None = None
    max_concurrent: int | None = None
    timeout_s: float | None = None


@dataclass(frozen=True)
class RerankSettings:
    """One provider's ``rerank`` kind block."""

    url: str
    model: str
    timeout_s: float | None = None


@dataclass(frozen=True)
class Provider:
    """A physical endpoint and the model kinds it serves."""

    id: str
    name: str
    base_url: str
    api_key: str = field(default="", repr=False)
    chat: ChatSettings | None = None
    embed: EmbedSettings | None = None
    rerank: RerankSettings | None = None


@dataclass(frozen=True)
class RoleSettings:
    """The resolved provider settings for one assigned role."""

    endpoint: str
    api_key: str = field(repr=False)
    model: str
    provider_id: str = ""
    api_style: str | None = None
    temperature: float | None = None
    max_tokens: int | None = None
    timeout_s: float | None = None
    batch_size: int | None = None
    max_concurrent: int | None = None


@dataclass(frozen=True)
class ModelConfig:
    """A parsed ``model_config`` row; empty when the row cannot be used."""

    providers: tuple[Provider, ...] = ()
    roles: dict[str, RoleSettings] = field(default_factory=dict)


_EMPTY = ModelConfig()

_cache_lock = threading.Lock()
_cached: ModelConfig | None = None
_cached_deadline = 0.0


def _clock() -> float:
    """Monotonic clock, patched by tests instead of sleeping."""
    return time.monotonic()


def _cache_ttl() -> float:
    raw = os.environ.get(MODEL_CONFIG_CACHE_TTL_ENV)
    if raw is None:
        return DEFAULT_MODEL_CONFIG_CACHE_TTL_S
    try:
        return max(0.0, float(raw))
    except (TypeError, ValueError):
        return DEFAULT_MODEL_CONFIG_CACHE_TTL_S


def _read_configuration_value() -> object | None:
    """Return the raw ``configurations.value`` for our key, or ``None``."""
    with psycopg.connect(get_postgres_connection_string(), connect_timeout=3) as conn:
        with conn.cursor() as cur:
            cur.execute(
                f"SELECT value FROM {FRONTEND_SCHEMA}.configurations WHERE key = %s",
                (MODEL_CONFIG_KEY,),
            )
            row = cur.fetchone()
    return row[0] if row else None


def _as_float(value: object) -> float | None:
    if isinstance(value, bool) or not isinstance(value, (int, float, str)):
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _as_int(value: object) -> int | None:
    if isinstance(value, bool) or not isinstance(value, int):
        return None
    return value


def _is_http_url(value: object) -> bool:
    return isinstance(value, str) and value.startswith(_HTTP_PREFIXES)


def _parse_chat(value: object) -> ChatSettings | None:
    if not isinstance(value, dict):
        return None
    model = value.get("model")
    if not isinstance(model, str) or not model:
        return None
    api_style = value.get("api_style")
    if api_style not in ("openai", "nvidia"):
        api_style = None
    return ChatSettings(
        model=model,
        api_style=api_style,
        temperature=_as_float(value.get("temperature")),
        max_tokens=_as_int(value.get("max_tokens")),
        timeout_s=_as_float(value.get("timeout_s")),
    )


def _parse_embed(value: object) -> EmbedSettings | None:
    if not isinstance(value, dict):
        return None
    model = value.get("model")
    if not isinstance(model, str) or not model:
        return None
    return EmbedSettings(
        model=model,
        dimensions=_as_int(value.get("dimensions")),
        batch_size=_as_int(value.get("batch_size")),
        max_concurrent=_as_int(value.get("max_concurrent")),
        timeout_s=_as_float(value.get("timeout_s")),
    )


def _parse_rerank(value: object) -> RerankSettings | None:
    if not isinstance(value, dict):
        return None
    url = value.get("url")
    model = value.get("model")
    if not _is_http_url(url) or not isinstance(model, str) or not model:
        return None
    return RerankSettings(
        url=url,
        model=model,
        timeout_s=_as_float(value.get("timeout_s")),
    )


def _parse_provider(value: object) -> Provider | None:
    if not isinstance(value, dict):
        return None
    provider_id = value.get("id")
    if not isinstance(provider_id, str) or not provider_id:
        return None
    base_url = value.get("base_url")
    if not _is_http_url(base_url):
        return None

    chat = _parse_chat(value.get("chat"))
    embed = _parse_embed(value.get("embed"))
    rerank = _parse_rerank(value.get("rerank"))
    if chat is None and embed is None and rerank is None:
        return None

    name = value.get("name")
    api_key = value.get("api_key")
    return Provider(
        id=provider_id,
        name=name if isinstance(name, str) else "",
        base_url=base_url,
        api_key=api_key if isinstance(api_key, str) else "",
        chat=chat,
        embed=embed,
        rerank=rerank,
    )


def _role_settings(role: str, provider: Provider) -> RoleSettings | None:
    """The role's settings from *provider*, or ``None`` when the kind is missing."""
    kind = KIND_BY_ROLE[role]
    if kind == "chat":
        block = provider.chat
        if block is None:
            return None
        return RoleSettings(
            endpoint=provider.base_url,
            api_key=provider.api_key,
            model=block.model,
            provider_id=provider.id,
            api_style=block.api_style,
            temperature=block.temperature,
            max_tokens=block.max_tokens,
            timeout_s=block.timeout_s,
        )
    if kind == "embed":
        block = provider.embed
        if block is None:
            return None
        return RoleSettings(
            endpoint=provider.base_url,
            api_key=provider.api_key,
            model=block.model,
            provider_id=provider.id,
            timeout_s=block.timeout_s,
            batch_size=block.batch_size,
            max_concurrent=block.max_concurrent,
        )
    block = provider.rerank
    if block is None:
        return None
    return RoleSettings(
        endpoint=block.url,
        api_key=provider.api_key,
        model=block.model,
        provider_id=provider.id,
        timeout_s=block.timeout_s,
    )


def _parse_config(raw: object) -> ModelConfig | None:
    """Parse one stored row, or ``None`` when it cannot be used at all."""
    if isinstance(raw, (bytes, bytearray)):
        raw = raw.decode("utf-8")
    if not isinstance(raw, str) or not raw.strip():
        return None
    data = json.loads(raw)
    if not isinstance(data, dict) or data.get("version") != 1:
        return None

    providers_value = data.get("providers")
    if not isinstance(providers_value, list):
        return None

    providers: list[Provider] = []
    by_id: dict[str, Provider] = {}
    for item in providers_value:
        provider = _parse_provider(item)
        if provider is None or provider.id in by_id:
            continue
        providers.append(provider)
        by_id[provider.id] = provider

    roles_value = data.get("roles")
    assignments = roles_value if isinstance(roles_value, dict) else {}
    roles: dict[str, RoleSettings] = {}
    for role, kind in KIND_BY_ROLE.items():
        assignment = assignments.get(role)
        if not isinstance(assignment, dict) or assignment.get("kind") != kind:
            continue
        provider_id = assignment.get("provider_id")
        provider = by_id.get(provider_id) if isinstance(provider_id, str) else None
        if provider is None:
            continue
        settings = _role_settings(role, provider)
        if settings is not None:
            roles[role] = settings

    return ModelConfig(providers=tuple(providers), roles=roles)


def _load_uncached() -> ModelConfig:
    """Read and parse the row, logging at most one warning per failed load."""
    try:
        raw = _read_configuration_value()
    except Exception as exc:  # noqa: BLE001 -- the reader must never raise
        logger.warning(
            "Model configuration is unreadable (%s: %s); using environment defaults",
            type(exc).__name__,
            exc,
        )
        return _EMPTY

    if raw is None:
        return _EMPTY

    try:
        config = _parse_config(raw)
    except Exception as exc:  # noqa: BLE001 -- total parsing
        logger.warning(
            "Model configuration row is malformed (%s); using environment defaults",
            type(exc).__name__,
        )
        return _EMPTY
    if config is None:
        logger.warning(
            "Model configuration row is not a usable version-1 configuration; "
            "using environment defaults"
        )
        return _EMPTY
    return config


def load_model_config() -> ModelConfig:
    """Return the parsed configuration, cached for a few seconds.

    Never raises. The hit path takes one lock and compares one deadline; a
    miss reads the row once and caches even a failure so an unreachable
    database is not contacted on every call.
    """
    global _cached, _cached_deadline
    with _cache_lock:
        if _cached is not None and _clock() < _cached_deadline:
            return _cached
        config = _load_uncached()
        _cached = config
        _cached_deadline = _clock() + _cache_ttl()
        return config


def invalidate_model_config() -> None:
    """Drop this process's cached configuration so the next read reloads it."""
    global _cached, _cached_deadline
    with _cache_lock:
        _cached = None
        _cached_deadline = 0.0


def get_role_settings(role: str) -> RoleSettings | None:
    """The database assignment for *role*, or ``None`` when it is unassigned."""
    return load_model_config().roles.get(role)


#: Legacy env names still honored under ``DEFAULT_MODELS_*``. Duplicated here
#: rather than imported from ``utils.model_config``, which imports this module.
_LEGACY_ENV_BY_FIELD = {
    "API_KEY": "NVIDIA_API_KEY",
    "ENDPOINT": "BASE_URL",
    "MODEL": "MODEL_NAME",
}


def _env_for_field(role: str, field: str) -> bool:
    if os.environ.get(f"{role}_{field}"):
        return True
    if os.environ.get(f"DEFAULT_MODELS_{field}"):
        return True
    return bool(os.environ.get(_LEGACY_ENV_BY_FIELD.get(field, "")))


def role_source(role: str) -> Literal["database", "environment", "builtin"]:
    """Where *role*'s effective settings come from."""
    if get_role_settings(role) is not None:
        return "database"
    if any(_env_for_field(role, field) for field in ("ENDPOINT", "API_KEY", "MODEL")):
        return "environment"
    return "builtin"
