# SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
# All rights reserved.
# SPDX-License-Identifier: Apache-2.0

"""Accept an Auto Ontology key embedded in the MCP URL.

MCP clients send ``Authorization: Bearer`` and nothing else, so a key that
arrived in the path — ``/mcp/<key>``, the URL Settings > MCP Integration hands
out — would never reach the verifier. The middleware rewrites the path to
``/mcp`` and adds the header, after which the keyed request behaves exactly like
an OAuth bearer: same verifier, same upstream forwarding, same per-caller
permissions.

It has to run *before* FastMCP's ``AuthenticationMiddleware``, which resolves the
bearer into ``scope["user"]`` and never revisits it. Appending this middleware to
``mcp.run(middleware=...)`` would place it after that resolution and every keyed
request would be answered 401, so ``auto_ontology_auth`` puts it first in the
provider's own middleware list instead (see :class:`KeyedUrlAuthProvider`).
"""

from __future__ import annotations

import re
from typing import Any

# The MCP endpoint, and the token charset the API-key plugin mints
# (`auto_ontology_` + letters). A key can therefore never need escaping, and
# `/mcp/` or a path with other characters stays a 404 instead of silently
# becoming an unauthenticated `/mcp` request.
MCP_PATH = "/mcp"
KEYED_MCP_PATH_RE = re.compile(r"^/mcp/(?P<key>[A-Za-z0-9_]+)$")

# OAuth resource metadata for a keyed URL. RFC 9728 derives the metadata path
# from the resource, so a client dialling `/mcp/<key>` asks for this one first.
WELL_KNOWN_MCP_PATH = "/.well-known/oauth-protected-resource/mcp"
KEYED_WELL_KNOWN_PREFIX = f"{WELL_KNOWN_MCP_PATH}/"


def _rewrite_path(scope: dict[str, Any], path: str, token: str | None) -> None:
    """Point the request at ``path``, injecting ``token`` as its bearer.

    The scope dict is mutated in place rather than copied: the server that
    writes the access log holds this same dict, so the logged path is the
    rewritten one. The key never reaches a log line.

    A caller-supplied ``Authorization`` is left exactly as it is; only a request
    that arrived without one gets the token from the path.
    """
    scope["path"] = path
    scope["raw_path"] = path.encode()

    if token is None:
        return

    headers = scope.get("headers") or []
    if any(name.lower() == b"authorization" for name, _ in headers):
        return
    scope["headers"] = [*headers, (b"authorization", f"Bearer {token}".encode())]


class KeyPathMiddleware:
    """ASGI middleware turning ``/mcp/<key>`` into ``/mcp`` + a bearer header."""

    def __init__(self, app: Any) -> None:
        self.app = app

    async def __call__(self, scope: dict[str, Any], receive: Any, send: Any) -> None:
        if scope.get("type") == "http":
            path = scope.get("path", "")
            match = KEYED_MCP_PATH_RE.match(path)
            if match:
                _rewrite_path(scope, MCP_PATH, match.group("key"))
            elif path.startswith(KEYED_WELL_KNOWN_PREFIX):
                _rewrite_path(scope, WELL_KNOWN_MCP_PATH, None)
        await self.app(scope, receive, send)


__all__ = [
    "KEYED_MCP_PATH_RE",
    "KEYED_WELL_KNOWN_PREFIX",
    "MCP_PATH",
    "WELL_KNOWN_MCP_PATH",
    "KeyPathMiddleware",
]
