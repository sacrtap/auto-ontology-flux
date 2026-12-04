# SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
# All rights reserved.
# SPDX-License-Identifier: Apache-2.0

"""The chat request's language and what the run does with it.

The agent runs in a subprocess, so the language cannot ride on a request-scoped
ContextVar: it is part of the request model and of the tuple handed to the
worker. These tests pin both ends of that wire.
"""

import threading
import uuid
from typing import Any, Iterator

import pytest

from auto_ontology.server.chat import router
from auto_ontology.server.chat.helpers import ChatRequest


@pytest.mark.parametrize("language", ["en", "zh-CN"])
def test_a_supported_language_is_kept(language: str) -> None:
    assert ChatRequest(question="q", language=language).language == language


def test_the_default_language_is_english() -> None:
    assert ChatRequest(question="q").language == "en"


@pytest.mark.parametrize("language", ["fr", "zh-TW", "tlh"])
def test_an_unknown_language_means_english(language: str) -> None:
    """An old or careless client must not be rejected for this field."""
    assert ChatRequest(question="q", language=language).language == "en"


def _run_pump(events: Iterator[dict[str, Any]], language: str) -> list[dict[str, Any]]:
    """Drain *events* through ``_pump`` for a run in *language*."""

    class _FakeWorker:
        def events(self) -> Iterator[dict[str, Any]]:
            return events

    slot = router._Slot(
        key=f"user:{uuid.uuid4()}",
        worker=_FakeWorker(),  # type: ignore[arg-type]
        user_id=None,
        conversation_id=uuid.uuid4(),
        analytics_id=None,
        question="q",
        language=language,
        client_alive=threading.Event(),
        cancelled=threading.Event(),
        released=threading.Event(),
    )
    router._pump(slot)
    return slot.buffer


def test_step_labels_read_in_the_run_language(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(router, "_build_charts_event", lambda *_args: None)
    monkeypatch.setattr(router, "_release", lambda _slot: None)

    buffer = _run_pump(
        iter([{"type": "step", "phase": "start", "node": "react_sql_agent"}]),
        "zh-CN",
    )

    assert buffer[0]["label"] == "正在检索数据并编写 SQL"


def test_an_english_run_keeps_its_english_labels(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(router, "_build_charts_event", lambda *_args: None)
    monkeypatch.setattr(router, "_release", lambda _slot: None)

    buffer = _run_pump(
        iter([{"type": "step", "phase": "start", "node": "react_sql_agent"}]),
        "en",
    )

    assert buffer[0]["label"] == "Searching the data and writing SQL"


def test_a_stream_failure_prefix_reads_in_the_run_language(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(router, "_build_charts_event", lambda *_args: None)
    monkeypatch.setattr(router, "_release", lambda _slot: None)

    def failing() -> Iterator[dict[str, Any]]:
        raise RuntimeError("worker died")
        yield  # pragma: no cover — the raise is the point

    buffer = _run_pump(failing(), "zh-CN")

    assert buffer[-1] == {
        "type": "error",
        "message": "Agent 流式响应失败：worker died",
    }


def test_an_english_stream_failure_is_unchanged(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(router, "_build_charts_event", lambda *_args: None)
    monkeypatch.setattr(router, "_release", lambda _slot: None)

    def failing() -> Iterator[dict[str, Any]]:
        raise RuntimeError("worker died")
        yield  # pragma: no cover — the raise is the point

    buffer = _run_pump(failing(), "en")

    assert buffer[-1]["message"] == "Agent stream failed: worker died"