# SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
# All rights reserved.
# SPDX-License-Identifier: Apache-2.0

"""A run's language reaches the agent state and everything it writes for the user.

English stays byte-identical; Chinese is a translation of the sentence, never of
the question, the SQL or a node name.
"""

import importlib
from types import ModuleType, SimpleNamespace
from typing import Any, Iterator

import pytest

from auto_ontology.utils import llm_invoke


@pytest.fixture(name="main")
def main_fixture(monkeypatch: pytest.MonkeyPatch) -> ModuleType:
    """Import the entry point without a configured LLM, as the stream tests do."""
    monkeypatch.setattr(llm_invoke, "get_llm_client", lambda **_kwargs: None)
    monkeypatch.setattr(
        llm_invoke, "get_non_reasoning_llm_client", lambda **_kwargs: None
    )
    return importlib.import_module("auto_ontology.retrieval.text_to_sql.main")


def test_the_state_carries_the_language(main: ModuleType) -> None:
    state = main._build_state(
        {
            "question": "q",
            "connectors": [SimpleNamespace(dialect="sqlite")],
            "language": "zh-CN",
        }
    )

    assert state["language"] == "zh-CN"


def test_an_unknown_language_means_english(main: ModuleType) -> None:
    state = main._build_state(
        {
            "question": "q",
            "connectors": [SimpleNamespace(dialect="sqlite")],
            "language": "tlh",
        }
    )

    assert state["language"] == "en"


def test_the_thoughts_summary_labels_read_in_the_run_language(
    main: ModuleType,
) -> None:
    log = [{"node": "react_sql_agent", "text": "正在检索：revenue"}]

    assert main._build_thoughts_summary(log, "en") == (
        "- Searching the data and writing SQL: 正在检索：revenue"
    )
    assert main._build_thoughts_summary(log, "zh-CN") == (
        "- 正在检索数据并编写 SQL: 正在检索：revenue"
    )


def _failing_steps(_state: Any, _steps: Any) -> Iterator[tuple[str, str, Any]]:
    yield ("start", "react_sql_agent", None)
    raise KeyError("boom")


def _failure_message(
    main: ModuleType, monkeypatch: pytest.MonkeyPatch, language: str
) -> str:
    monkeypatch.setattr(
        main,
        "_build_state",
        lambda payload: {"path_state": {}, "language": language},
    )
    monkeypatch.setattr(main, "run_steps", _failing_steps)

    events = list(main.stream_agent_response({"question": "q"}))

    assert events[-1]["type"] == "error"
    return events[-1]["message"]


def test_the_failure_prefix_is_unchanged_in_english(
    main: ModuleType, monkeypatch: pytest.MonkeyPatch
) -> None:
    assert _failure_message(main, monkeypatch, "en") == (
        "Agent failed after react_sql_agent: 'boom'"
    )


def test_the_failure_prefix_reads_in_the_run_language(
    main: ModuleType, monkeypatch: pytest.MonkeyPatch
) -> None:
    message = _failure_message(main, monkeypatch, "zh-CN")

    assert message == "Agent 在 react_sql_agent 之后失败：'boom'"
    assert "react_sql_agent" in message