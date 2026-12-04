# SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
# All rights reserved.
# SPDX-License-Identifier: Apache-2.0

"""The thinking-bubble lines a ReAct episode records, in either language.

The question text and the identifiers inside a line are the user's, so only the
sentence around them changes.
"""

import pytest

from auto_ontology.retrieval.text_to_sql.react.agent import _tool_thought
from auto_ontology.retrieval.text_to_sql.react.mode import ToolName


def test_english_is_unchanged() -> None:
    call = {"name": ToolName.RETRIEVE, "args": {"query": "revenue"}}

    assert _tool_thought(call) == "Searching for: revenue"
    assert _tool_thought(call, "en") == "Searching for: revenue"


def test_chinese_translates_the_sentence_and_keeps_the_query() -> None:
    call = {"name": ToolName.RETRIEVE, "args": {"query": "revenue"}}

    assert _tool_thought(call, "zh-CN") == "正在检索：revenue"


def test_chinese_translates_an_information_lookup() -> None:
    call = {
        "name": ToolName.RETRIEVE,
        "args": {"purpose": "information", "query": "tables"},
    }

    assert _tool_thought(call, "zh-CN") == "正在查询目录：tables"


def test_an_empty_information_lookup_says_everything_in_chinese() -> None:
    call = {"name": ToolName.RETRIEVE, "args": {"purpose": "information"}}

    assert _tool_thought(call, "en") == "Looking up the catalog: everything"
    assert _tool_thought(call, "zh-CN") == "正在查询目录：全部"


@pytest.mark.parametrize(
    ("call", "english", "chinese"),
    [
        (
            {"name": ToolName.RUN_SQL, "args": {"sql": "SELECT 1"}},
            "Running a query to check the data.",
            "正在运行查询以检查数据。",
        ),
        (
            {"name": ToolName.PREDICT, "args": {}},
            "Predicting with KumoRFM.",
            "正在使用 KumoRFM 进行预测。",
        ),
        (
            {"name": ToolName.SUBMIT, "args": {"sql": ""}},
            "Answering from what is recorded, without a query.",
            "基于已记录的信息作答，不运行查询。",
        ),
        (
            {"name": ToolName.SUBMIT, "args": {"sql": "SELECT 1"}},
            "Submitting the final query.",
            "正在提交最终查询。",
        ),
    ],
)
def test_every_line_has_a_chinese_form(
    call: dict, english: str, chinese: str
) -> None:
    assert _tool_thought(call, "en") == english
    assert _tool_thought(call, "zh-CN") == chinese


def test_a_read_turn_names_the_conversation_verbatim() -> None:
    call = {
        "name": ToolName.READ_TURN,
        "args": {"turn": 3, "conversation": "orders-chat"},
    }

    assert (
        _tool_thought(call, "zh-CN") == "正在阅读 orders-chat 的第 3 轮对话。"
    )