# SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
# All rights reserved.
# SPDX-License-Identifier: Apache-2.0

"""The keyed URL: a key in the path becomes the bearer the verifier reads."""

from __future__ import annotations

import asyncio
from typing import Any

from auto_ontology_mcp.key_path import KEYED_WELL_KNOWN_PREFIX, KeyPathMiddleware

KEY = "auto_ontology_abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUV"


def _scope(path: str, headers: list[tuple[bytes, bytes]] | None = None) -> dict[str, Any]:
    return {
        "type": "http",
        "path": path,
        "raw_path": path.encode(),
        "root_path": "",
        "headers": headers or [],
    }


def _run(scope: dict[str, Any]) -> dict[str, Any]:
    """Send one request through the middleware and return what the app saw."""
    seen: dict[str, Any] = {}

    async def app(inner: dict[str, Any], _receive: Any, _send: Any) -> None:
        seen.update(inner)

    async def receive() -> dict[str, Any]:
        return {"type": "http.request"}

    async def send(_message: Any) -> None:
        return None

    asyncio.run(KeyPathMiddleware(app)(scope, receive, send))
    return seen


def _authorization(scope: dict[str, Any]) -> list[str]:
    return [
        value.decode()
        for name, value in scope["headers"]
        if name.lower() == b"authorization"
    ]


def test_a_key_in_the_path_becomes_the_bearer() -> None:
    seen = _run(_scope(f"/mcp/{KEY}"))

    assert seen["path"] == "/mcp"
    # The logged path is the rewritten one, so the key never reaches a log line.
    assert seen["raw_path"] == b"/mcp"
    assert _authorization(seen) == [f"Bearer {KEY}"]


def test_a_caller_supplied_bearer_is_not_replaced() -> None:
    scope = _scope(f"/mcp/{KEY}", [(b"authorization", b"Bearer fresh-token")])

    seen = _run(scope)

    assert seen["path"] == "/mcp"
    assert _authorization(seen) == ["Bearer fresh-token"]


def test_the_keyed_resource_metadata_path_is_canonicalised() -> None:
    seen = _run(_scope(f"{KEYED_WELL_KNOWN_PREFIX}{KEY}"))

    assert seen["path"] == "/.well-known/oauth-protected-resource/mcp"
    assert _authorization(seen) == []


def test_an_empty_or_malformed_key_stays_a_miss() -> None:
    for path in ("/mcp/", "/mcp", "/mcp/key with space", f"/mcp/{KEY}/tools"):
        seen = _run(_scope(path))
        assert seen["path"] == path, path
        assert _authorization(seen) == [], path


def test_a_non_http_scope_is_passed_through() -> None:
    seen = _run({"type": "lifespan", "path": f"/mcp/{KEY}"})

    assert seen["path"] == f"/mcp/{KEY}"
