# SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
# All rights reserved.
# SPDX-License-Identifier: Apache-2.0

"""Probe and effective-configuration endpoints for model settings.

The Settings page writes the ``model_config`` row through the Next.js API; these
routes are what it calls to answer the two questions Prisma cannot:

* **Does this endpoint actually work?** ``/configurations/models/test`` sends the
  same request shape production sends for the chosen kind — the OpenAI chat
  completions call, the OpenAI embeddings call with the NVIDIA ``extra_body``
  fields, or the rerank payload matching the URL's schema. A green test is
  evidence the saved configuration will work, not a ping of the host.
* **What is each role using right now?** ``/configurations/models/effective``
  answers from ``resolve()``'s own tables, so it cannot disagree with the
  services about a fallback. Re-deriving the env/builtin chain in TypeScript
  would eventually drift from it.

Both routes are admin-only at the Next.js edge. They are reachable verbatim
through ``proxyToBackend`` because their paths match the frontend routes.
"""

from __future__ import annotations

import logging
import time
from typing import Any, Literal

import httpx
from fastapi import APIRouter
from pydantic import BaseModel, Field, field_validator

from auto_ontology.infra.model_settings import (
    KIND_BY_ROLE,
    Provider,
    get_role_settings,
    load_model_config,
    role_source,
)
from auto_ontology.utils.model_config import resolve
from auto_ontology.utils.rerank import rerank_hits

logger = logging.getLogger(__name__)

router = APIRouter()

#: A probe is a diagnostic, not a generation: it must answer quickly even when
#: the endpoint is slow, so an unset per-provider timeout falls back to this.
_PROBE_TIMEOUT_S = 30.0
#: How much of an upstream error body is worth showing in a settings dialog.
_ERROR_EXCERPT = 300


class ChatDraft(BaseModel):
    """``chat`` kind block as sent by the settings form."""

    model: str = Field(min_length=1)
    api_style: Literal["openai", "nvidia"] | None = None
    temperature: float | None = None
    max_tokens: int | None = None
    timeout_s: float | None = Field(default=None, gt=0)


class EmbedDraft(BaseModel):
    """``embed`` kind block as sent by the settings form."""

    model: str = Field(min_length=1)
    dimensions: int | None = None
    batch_size: int | None = Field(default=None, gt=0)
    max_concurrent: int | None = Field(default=None, gt=0)
    timeout_s: float | None = Field(default=None, gt=0)


class RerankDraft(BaseModel):
    """``rerank`` kind block. ``url`` is the full ranking URL."""

    url: str = Field(min_length=1)
    model: str = Field(min_length=1)
    timeout_s: float | None = Field(default=None, gt=0)

    @field_validator("url")
    @classmethod
    def _http_url(cls, value: str) -> str:
        if not value.startswith(("http://", "https://")):
            raise ValueError("must start with http:// or https://")
        return value


class ProviderDraft(BaseModel):
    """A provider as the form holds it, before or instead of saving."""

    base_url: str = ""
    api_key: str | None = None
    chat: ChatDraft | None = None
    embed: EmbedDraft | None = None
    rerank: RerankDraft | None = None

    @field_validator("base_url")
    @classmethod
    def _http_url(cls, value: str) -> str:
        if value and not value.startswith(("http://", "https://")):
            raise ValueError("must start with http:// or https://")
        return value


class TestRequest(BaseModel):
    """Either a saved provider id, a draft, or both.

    A draft field wins over the stored value for the same key. A blank or absent
    ``api_key`` reuses the stored key, so testing an existing provider does not
    require retyping the secret.
    """

    kind: Literal["chat", "embed", "rerank"]
    provider_id: str | None = None
    provider: ProviderDraft | None = None


class TestResponse(BaseModel):
    """The probe result. Upstream failures are a 200 with ``ok: false``."""

    ok: bool
    latency_ms: int
    status: int | None = None
    error: str | None = None
    dimensions: int | None = None


class EffectiveRole(BaseModel):
    """What one role will use for its next model call."""

    source: Literal["database", "environment", "builtin"]
    endpoint: str
    model: str
    key_set: bool
    provider_id: str | None = None
    kind: Literal["chat", "embed", "rerank"]


def _probe_post(
    url: str, *, json: Any, headers: dict[str, str], timeout: float
) -> httpx.Response:
    """One probe request; split out so tests can answer it without a network."""
    return httpx.post(url, json=json, headers=headers, timeout=timeout)


def _excerpt(response: httpx.Response) -> str:
    text = (response.text or "").strip()
    return text[:_ERROR_EXCERPT] if text else response.reason_phrase


def _auth_headers(api_key: str) -> dict[str, str]:
    headers = {"Content-Type": "application/json"}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"
    return headers


def _stored_provider(provider_id: str | None) -> Provider | None:
    if not provider_id:
        return None
    for provider in load_model_config().providers:
        if provider.id == provider_id:
            return provider
    return None


def _merged_values(
    request: TestRequest,
) -> tuple[str, str, ChatDraft | EmbedDraft | RerankDraft] | str:
    """Effective ``(base_url, api_key, kind block)``, or an error message.

    The stored provider is the base; a draft overrides it field by field. A
    missing kind block on either side means the provider does not serve the
    requested kind, which is a configuration error worth naming precisely.
    """
    stored = _stored_provider(request.provider_id)
    draft = request.provider

    base_url = (draft.base_url if draft else "") or (stored.base_url if stored else "")
    api_key = (draft.api_key if draft else "") or (stored.api_key if stored else "")

    block: Any = None
    if draft is not None:
        block = getattr(draft, request.kind)
    if block is None and stored is not None:
        block = getattr(stored, request.kind)
    if not base_url:
        return "No provider was supplied and no stored provider matches this id."
    if block is None:
        return f"This provider has no {request.kind} configuration."
    return base_url, api_key, block


def _chat_probe(
    base_url: str, api_key: str, block: ChatDraft, timeout: float
) -> tuple[bool, int | None, str | None, int | None]:
    url = f"{base_url.rstrip('/')}/chat/completions"
    payload = {
        "model": block.model,
        "messages": [{"role": "user", "content": "ping"}],
        "max_tokens": 1,
        "stream": False,
    }
    try:
        response = _probe_post(
            url,
            json=payload,
            headers=_auth_headers(api_key),
            timeout=timeout,
        )
    except httpx.HTTPError as exc:
        return False, None, f"{type(exc).__name__}: {exc}", None

    if not response.is_success:
        return False, response.status_code, _excerpt(response), None
    try:
        choices = response.json().get("choices")
    except ValueError:
        return False, response.status_code, "Response is not JSON.", None
    if not isinstance(choices, list) or not choices:
        return False, response.status_code, "Response has no choices.", None
    return True, response.status_code, None, None


def _embed_url(base_url: str) -> str:
    """The embeddings URL for *base_url*.

    Configs carry both ``.../v1`` and ``.../v1/embeddings``; production strips the
    suffix before the client appends it, and the probe must accept both too.
    """
    url = base_url.rstrip("/").removesuffix("/embeddings")
    return f"{url}/embeddings"


def _embed_probe(
    base_url: str, api_key: str, block: EmbedDraft, timeout: float
) -> tuple[bool, int | None, str | None, int | None]:
    payload = {
        "model": block.model,
        "input": ["ping"],
        "encoding_format": "float",
        # NVIDIA's embedding NIMs read these from the body; OpenAI-compatible
        # servers ignore unknown fields.
        "input_type": "query",
        "truncate": "END",
        "modality": "text",
    }
    try:
        response = _probe_post(
            _embed_url(base_url),
            json=payload,
            headers=_auth_headers(api_key),
            timeout=timeout,
        )
    except httpx.HTTPError as exc:
        return False, None, f"{type(exc).__name__}: {exc}", None

    if not response.is_success:
        return False, response.status_code, _excerpt(response), None
    try:
        data = response.json().get("data")
        vector = data[0]["embedding"]
        dimensions = len(vector)
    except (ValueError, KeyError, IndexError, TypeError):
        return False, response.status_code, "Response has no embedding vector.", None
    return True, response.status_code, None, dimensions


def _rerank_probe(
    base_url: str, api_key: str, block: RerankDraft, timeout: float
) -> tuple[bool, int | None, str | None, int | None]:
    try:
        rerank_hits(
            "ping",
            [{"text": "ping"}, {"text": "pong"}],
            rerank_invoke_url=block.url or base_url,
            model_name=block.model,
            api_key=api_key,
            timeout_s=timeout,
        )
    except httpx.HTTPStatusError as exc:
        return False, exc.response.status_code, _excerpt(exc.response), None
    except Exception as exc:  # noqa: BLE001 -- a probe never raises
        return False, None, f"{type(exc).__name__}: {exc}", None
    return True, 200, None, None


@router.post("/configurations/models/test", response_model=TestResponse)
def test_model_configuration(request: TestRequest) -> dict[str, Any]:
    """Probe one kind of one provider and report what the endpoint answered.

    Always 200: a wrong URL, a rejected key, or a timeout is a result the
    settings dialog renders, not a server error. ``dimensions`` is set for
    ``embed`` so the page can refuse a provider the pgvector columns cannot
    store (they are ``vector(2048)``).
    """
    merged = _merged_values(request)
    if isinstance(merged, str):
        return {"ok": False, "latency_ms": 0, "status": None, "error": merged}
    base_url, api_key, block = merged
    timeout = getattr(block, "timeout_s", None) or _PROBE_TIMEOUT_S

    started = time.monotonic()
    if request.kind == "chat":
        ok, status, error, dimensions = _chat_probe(base_url, api_key, block, timeout)
    elif request.kind == "embed":
        ok, status, error, dimensions = _embed_probe(base_url, api_key, block, timeout)
    else:
        ok, status, error, dimensions = _rerank_probe(base_url, api_key, block, timeout)
    latency_ms = int(round((time.monotonic() - started) * 1000))

    return {
        "ok": ok,
        "latency_ms": latency_ms,
        "status": status,
        "error": error,
        "dimensions": dimensions,
    }


@router.get("/configurations/models/effective", response_model=dict[str, EffectiveRole])
def effective_model_configuration() -> dict[str, EffectiveRole]:
    """The effective endpoint/model and its source for all four roles.

    ``source`` is ``database`` when the role has a saved assignment,
    ``environment`` when any of the role/default/legacy env vars is set, and
    ``builtin`` otherwise — exactly the chain ``resolve()`` applies. The key
    itself is never returned; ``key_set`` says whether one exists.
    """
    effective: dict[str, EffectiveRole] = {}
    for role, kind in KIND_BY_ROLE.items():
        settings = get_role_settings(role)
        effective[role] = EffectiveRole(
            source=role_source(role),
            endpoint=settings.endpoint if settings else resolve(role, "ENDPOINT"),
            model=settings.model if settings else resolve(role, "MODEL"),
            key_set=bool(settings.api_key if settings else resolve(role, "API_KEY")),
            provider_id=settings.provider_id if settings else None,
            kind=kind,
        )
    return effective
