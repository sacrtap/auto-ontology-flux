# SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
# All rights reserved.
# SPDX-License-Identifier: Apache-2.0

"""The node labels a chat run shows, in either language."""

import pytest

from auto_ontology.retrieval.text_to_sql.node_labels import (
    NODE_LABELS,
    NODE_LABELS_ZH,
    node_label,
)


@pytest.mark.parametrize("name", list(NODE_LABELS))
def test_chinese_names_every_english_label(name: str) -> None:
    """A missing Chinese entry would show English mid-run."""
    assert NODE_LABELS_ZH[name]


def test_english_label_is_unchanged() -> None:
    assert node_label("react_sql_agent") == "Searching the data and writing SQL"
    assert node_label("react_sql_agent", "en") == "Searching the data and writing SQL"


def test_chinese_label_is_used_for_chinese_runs() -> None:
    assert node_label("format_and_respond", "zh-CN") == "正在整理回复"


def test_an_unknown_node_falls_through_to_its_name() -> None:
    """Never show a blank thinking step, in either language."""
    assert node_label("some_new_node", "en") == "some_new_node"
    assert node_label("some_new_node", "zh-CN") == "some_new_node"