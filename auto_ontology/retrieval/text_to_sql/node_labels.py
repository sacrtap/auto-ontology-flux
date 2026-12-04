# SPDX-FileCopyrightText: Copyright (c) 2024-2026, NVIDIA CORPORATION & AFFILIATES.
# All rights reserved.
# SPDX-License-Identifier: Apache-2.0

"""User-facing labels for pipeline node names.

Lives next to ``pipeline.py`` (the source of truth for node names)
rather than in ``auto_ontology.server.chat`` so the agent pipeline itself — e.g.
``main.py``'s ``stream_agent_response`` when it builds the final
``thoughts`` summary — can use the same labels without depending on the
server layer. The chat router reads them from here as well.

1-to-1 with the nodes added inside ``create_steps``. Unknown
nodes fall through to the raw node_name in callers so we never display a
blank thinking step.

:func:`node_label` is the only reader: it picks the label for the run's
language, so a Chinese chat shows Chinese step names and an English one is
unchanged.
"""

from __future__ import annotations

from auto_ontology.i18n import ZH_CN, normalize_language

NODE_LABELS: dict[str, str] = {
    "react_sql_agent": "Searching the data and writing SQL",
    "format_and_respond": "Formatting response",
    "unconstructable_sql_response": "SQL could not be constructed",
}

NODE_LABELS_ZH: dict[str, str] = {
    "react_sql_agent": "正在检索数据并编写 SQL",
    "format_and_respond": "正在整理回复",
    "unconstructable_sql_response": "无法构造 SQL",
}


def node_label(name: str, language: str | None = None) -> str:
    """The label for node *name* in *language*, or *name* itself if unknown."""
    if normalize_language(language) == ZH_CN:
        return NODE_LABELS_ZH.get(name) or NODE_LABELS.get(name, name)
    return NODE_LABELS.get(name, name)


__all__ = ["NODE_LABELS", "NODE_LABELS_ZH", "node_label"]
