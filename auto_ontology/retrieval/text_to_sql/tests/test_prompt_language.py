# SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
# All rights reserved.
# SPDX-License-Identifier: Apache-2.0

"""The answer-language directive appended to the system prompts.

Only Chinese adds anything: an English run reads exactly the prompt it read
before the directive existed.
"""

import pytest

from auto_ontology.retrieval.text_to_sql.react.mode import EpisodeMode
from auto_ontology.retrieval.text_to_sql.react import prompts


@pytest.mark.parametrize("mode", list(EpisodeMode))
def test_an_english_prompt_is_unchanged(mode: EpisodeMode) -> None:
    assert prompts.system_prompt_for(mode, None, language="en") == (
        prompts.system_prompt_for(mode, None)
    )


def test_the_chinese_directive_names_the_target_language() -> None:
    prompt = prompts.system_prompt_for(EpisodeMode.SQL, "sqlite", language="zh-CN")

    assert "Simplified Chinese" in prompt
    assert prompt.startswith(prompts.system_prompt_for(EpisodeMode.SQL, "sqlite"))


def test_the_no_sql_prompt_also_carries_the_directive() -> None:
    base = prompts.no_sql_system_prompt(True, False)
    chinese = prompts.no_sql_system_prompt(True, False, language="zh-CN")

    assert chinese.startswith(base)
    assert "Simplified Chinese" in chinese


def test_the_predict_prompt_also_carries_the_directive() -> None:
    prompt = prompts.system_prompt_for(EpisodeMode.PREDICT, None, language="zh-CN")

    assert prompt.startswith(prompts.PREDICT_SYSTEM_PROMPT)
    assert "Simplified Chinese" in prompt


def test_the_submit_response_is_no_longer_plain_english() -> None:
    """The answer follows the UI language, so the description cannot say English."""
    description = prompts.SUBMIT_TOOL["function"]["parameters"]["properties"][
        "response"
    ]["description"]

    assert "plain-language" in description
    assert "plain-English" not in description