# SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
# All rights reserved.
# SPDX-License-Identifier: Apache-2.0

"""Localized HTTP error responses.

An ``HTTPException``'s ``detail`` is the message the UI shows, and it has always
been English. This handler adds the Chinese translation beside it instead of
replacing it::

    {"detail": "Tag name is required", "message": "标签名称不能为空"}

``detail`` never changes, so existing API clients and tests keep matching the
same strings (the chat 409 is detected by ``detail``), and a caller that does
not know about ``message`` sees exactly what it saw before. For English, an
untranslated detail, or a non-string detail, the response is the default one —
the same body, status and headers FastAPI produced before this module existed.
"""

from __future__ import annotations

from fastapi import FastAPI, Request
from fastapi.exception_handlers import http_exception_handler
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from auto_ontology.i18n import DEFAULT_LOCALE, locale_from_header, tr

#: The header a client uses to ask for a language.
ACCEPT_LANGUAGE_HEADER = "accept-language"


async def http_exception_handler_localized(
    request: Request, exc: StarletteHTTPException
):
    """The default error body, plus ``message`` when a Chinese text exists."""
    # An error status is what carries a user-facing detail; a redirect or a
    # bodyless status delegates untouched, as the default handler decides
    # whether a body is allowed at all.
    if exc.status_code >= 400 and isinstance(exc.detail, str):
        language = locale_from_header(request.headers.get(ACCEPT_LANGUAGE_HEADER))
        if language != DEFAULT_LOCALE:
            message = tr(exc.detail, language)
            if message != exc.detail:
                return JSONResponse(
                    {"detail": exc.detail, "message": message},
                    status_code=exc.status_code,
                    headers=getattr(exc, "headers", None),
                )
    # Delegate rather than rebuild: the default handler also decides when a
    # status code forbids a body, and rebuilding that rule here would be a
    # second copy of it.
    return await http_exception_handler(request, exc)


def install_error_handler(app: FastAPI) -> None:
    """Serve HTTP errors in the request's language on *app*."""
    app.add_exception_handler(StarletteHTTPException, http_exception_handler_localized)


__all__ = [
    "ACCEPT_LANGUAGE_HEADER",
    "http_exception_handler_localized",
    "install_error_handler",
]
