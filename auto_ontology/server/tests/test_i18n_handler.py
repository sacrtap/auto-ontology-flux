# SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
# All rights reserved.
# SPDX-License-Identifier: Apache-2.0

"""The localized HTTP error body.

The contract under test is additive: ``detail`` stays byte-identical whatever
the language, and ``message`` appears only when the request asks for Chinese and
a translation exists.
"""

from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

from auto_ontology.server.i18n import install_error_handler


def _client() -> TestClient:
    app = FastAPI()
    install_error_handler(app)

    @app.get("/required")
    def required() -> dict:
        raise HTTPException(status_code=400, detail="Tag name is required")

    @app.get("/missing")
    def missing() -> dict:
        raise HTTPException(status_code=404, detail="Zone 'z1' not found")

    @app.get("/upstream")
    def upstream() -> dict:
        raise HTTPException(status_code=422, detail="relation 'orders' does not exist")

    @app.get("/headers")
    def headers() -> dict:
        raise HTTPException(
            status_code=503,
            detail="Conversation storage unavailable",
            headers={"Retry-After": "5"},
        )

    return TestClient(app)


def test_english_keeps_the_default_body() -> None:
    response = _client().get("/required", headers={"Accept-Language": "en"})

    assert response.status_code == 400
    assert response.json() == {"detail": "Tag name is required"}


def test_no_header_keeps_the_default_body() -> None:
    """An old client that sends no header sees exactly what it saw before."""
    response = _client().get("/required")

    assert response.json() == {"detail": "Tag name is required"}


def test_chinese_adds_the_message_and_keeps_the_detail() -> None:
    response = _client().get("/required", headers={"Accept-Language": "zh-CN"})

    assert response.status_code == 400
    assert response.json() == {
        "detail": "Tag name is required",
        "message": "标签名称不能为空",
    }


def test_a_rendered_detail_is_translated_without_touching_the_identifier() -> None:
    response = _client().get("/missing", headers={"Accept-Language": "zh-CN"})

    assert response.json() == {
        "detail": "Zone 'z1' not found",
        "message": "区域 'z1' 不存在",
    }


def test_an_upstream_error_stays_english() -> None:
    """``str(exc)`` text is not ours; adding a guess would be worse than English."""
    response = _client().get("/upstream", headers={"Accept-Language": "zh-CN"})

    assert response.status_code == 422
    assert response.json() == {"detail": "relation 'orders' does not exist"}


def test_the_exceptions_headers_survive() -> None:
    response = _client().get("/headers", headers={"Accept-Language": "zh-CN"})

    assert response.headers["Retry-After"] == "5"
    assert response.json()["message"] == "对话存储不可用"


def test_an_unsupported_language_keeps_the_default_body() -> None:
    response = _client().get("/required", headers={"Accept-Language": "fr-FR"})

    assert response.json() == {"detail": "Tag name is required"}