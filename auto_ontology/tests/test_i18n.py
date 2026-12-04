# SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
# All rights reserved.
# SPDX-License-Identifier: Apache-2.0

"""Locale negotiation and the English → Chinese catalog."""

import pytest

from auto_ontology import i18n


@pytest.mark.parametrize(
    "value",
    ["en", "EN", "en-US", "en-GB"],
)
def test_english_tags_are_recognized(value: str) -> None:
    assert i18n.supported_locale(value) == i18n.ENGLISH


@pytest.mark.parametrize(
    "value",
    ["zh", "zh-CN", "zh-cn", "zh-Hans", "zh-Hans-CN", "zh-SG"],
)
def test_simplified_chinese_tags_are_recognized(value: str) -> None:
    assert i18n.supported_locale(value) == i18n.ZH_CN


@pytest.mark.parametrize("value", [None, "", "  ", "fr", "de-DE", "zh-TW"])
def test_unknown_tags_are_not_locales(value: str | None) -> None:
    """R1: an unknown value is not an error, it is simply not ours."""
    assert i18n.supported_locale(value) is None


def test_unknown_language_normalizes_to_english() -> None:
    assert i18n.normalize_language(None) == i18n.ENGLISH
    assert i18n.normalize_language("klingon") == i18n.ENGLISH
    assert i18n.normalize_language("zh-CN") == i18n.ZH_CN


def test_missing_header_is_english() -> None:
    assert i18n.locale_from_header(None) == i18n.ENGLISH


def test_header_picks_the_chinese_tag() -> None:
    assert i18n.locale_from_header("zh-CN,zh;q=0.9,en;q=0.8") == i18n.ZH_CN


def test_quality_values_beat_position() -> None:
    assert i18n.locale_from_header("zh-CN;q=0.4, en;q=0.9") == i18n.ENGLISH


def test_unsupported_tags_never_win() -> None:
    assert i18n.locale_from_header("fr-FR, de;q=0.8, zh-CN;q=0.3") == i18n.ZH_CN
    assert i18n.locale_from_header("fr-FR, de;q=0.8") == i18n.ENGLISH


def test_a_zero_quality_tag_is_not_acceptable() -> None:
    assert i18n.locale_from_header("zh-CN;q=0, en;q=0.5") == i18n.ENGLISH


def test_a_malformed_header_falls_back_without_raising() -> None:
    assert i18n.locale_from_header(";;q=x, zh-CN") == i18n.ZH_CN
    assert i18n.locale_from_header(";;q=x") == i18n.ENGLISH


def test_english_renders_like_an_fstring() -> None:
    """English text is the source of truth and must not change at all."""
    assert (
        i18n.tr("Zone {zone_id!r} not found", i18n.ENGLISH, zone_id="z1")
        == "Zone 'z1' not found"
    )
    assert i18n.tr("Tag name is required", None) == "Tag name is required"


def test_a_static_detail_is_translated() -> None:
    assert i18n.tr("Tag name is required", i18n.ZH_CN) == "标签名称不能为空"


def test_an_authored_template_is_translated_with_its_values_untouched() -> None:
    message = i18n.tr(
        "Agent failed after {node}: {error}",
        i18n.ZH_CN,
        node="react_sql_agent",
        error="relation orders does not exist",
    )

    assert message == "Agent 在 react_sql_agent 之后失败：relation orders does not exist"


def test_a_rendered_fstring_detail_matches_its_pattern() -> None:
    """The exception handler only ever has the rendered detail."""
    assert i18n.tr("Zone 'z1' not found", i18n.ZH_CN) == "区域 'z1' 不存在"
    assert (
        i18n.tr("Tag 'orders' is not on column 'total'", i18n.ZH_CN)
        == "标签 'orders' 未应用于 column 'total'"
    )
    assert (
        i18n.tr("Connection test failed: password authentication failed", i18n.ZH_CN)
        == "连接测试失败：password authentication failed"
    )


def test_a_protected_tag_names_the_action_in_chinese() -> None:
    assert (
        i18n.tr(
            "The Orders tag is managed by the system and cannot be deleted", i18n.ZH_CN
        )
        == "标签 Orders 由系统管理，无法删除"
    )


def test_an_untranslated_detail_stays_english() -> None:
    """Pass-through ``str(exc)`` text is not ours to translate."""
    upstream = "relation 'orders' does not exist"

    assert i18n.tr(upstream, i18n.ZH_CN) == upstream
    assert i18n.tr("something nobody authored", i18n.ZH_CN) == (
        "something nobody authored"
    )


def test_every_exact_translation_differs_from_its_english_key() -> None:
    """A copied key would look translated and read English."""
    unchanged = [
        english
        for english, chinese in i18n._TRANSLATIONS.items()
        if english == chinese
    ]

    assert unchanged == []



def _authored_tr_strings() -> set[str]:
    """Every literal passed as ``tr()``'s message, outside the tests.

    A message the catalog does not hold silently stays English, which is
    invisible in review — so it is checked here instead.
    """
    import ast
    import pathlib

    root = pathlib.Path(__file__).resolve().parents[1]
    found: set[str] = set()
    for path in root.rglob("*.py"):
        if "tests" in path.parts or path.name.startswith("test_"):
            continue
        tree = ast.parse(path.read_text(), filename=str(path))
        for node in ast.walk(tree):
            if not isinstance(node, ast.Call):
                continue
            if getattr(node.func, "id", None) != "tr" or not node.args:
                continue
            first = node.args[0]
            if isinstance(first, ast.Constant) and isinstance(first.value, str):
                found.add(first.value)
            elif isinstance(first, ast.Name):
                # A module constant, e.g. ``_UNANSWERED``: resolve it.
                value = _constant_value(tree, first.id)
                if value is not None:
                    found.add(value)
    return found


def test_every_authored_tr_message_has_a_chinese_translation() -> None:
    messages = _authored_tr_strings()
    catalogued = set(i18n._TRANSLATIONS) | set(i18n._TEMPLATES)

    assert messages, "the sweep found no tr() call sites; it would pass vacuously"
    assert sorted(messages - catalogued) == []


class _Sample:
    """A stand-in for a runtime value inside a detail f-string."""

    def __init__(self, value: str = "sample") -> None:
        self.value = value

    def __repr__(self) -> str:
        return f"'{self.value}'"

    def __str__(self) -> str:
        return self.value


def _detail_variants() -> list[dict[str, object]]:
    """One environment per value set the routers actually pass.

    ``action`` is the one place a call site branches between two words, and a
    pattern exists for each, so both are rendered.
    """
    base = {
        "target_type": _Sample("table"),
        "action": "renamed",
        "tag": {"name": "Orders"},
    }
    return [dict(base), {**base, "action": "deleted"}]


def _render_fstring(node, env: dict[str, object]) -> str:
    """Render an ``JoinedStr`` with *env*, keeping its ``!r`` formatting."""
    import ast

    parts: list[str] = []
    for value in node.values:
        if isinstance(value, ast.Constant):
            parts.append(str(value.value))
            continue
        expression = ast.Expression(value.value)
        root = ast.unparse(value.value).split("[")[0].split(".")[0]
        context = {root: env.get(root, _Sample()), "__builtins__": {}}
        parts.append(
            str(
                eval(  # noqa: S307 — a literal f-string from our own source
                    compile(expression, "<detail>", "eval"), context
                )
            )
        )
    return "".join(parts)



def _authored_values(tree) -> list[str]:
    """Every authored detail string in one module's syntax tree.

    A detail is either a string literal, an f-string, or a name assigned one of
    those earlier in the module or function (``detail = f"..."``).
    """
    import ast

    assigned: dict[str, list[object]] = {}
    for node in ast.walk(tree):
        if isinstance(node, ast.Assign):
            for target in node.targets:
                if isinstance(target, ast.Name):
                    assigned.setdefault(target.id, []).append(node.value)

    def render(values: list[object]) -> list[str]:
        rendered: list[str] = []
        for value in values:
            if isinstance(value, ast.Constant) and isinstance(value.value, str):
                rendered.append(value.value)
            elif isinstance(value, ast.JoinedStr):
                rendered.extend(
                    _render_fstring(value, env) for env in _detail_variants()
                )
            elif isinstance(value, ast.Name):
                rendered.extend(render(assigned.get(value.id, [])))
        return rendered

    found: list[str] = []
    for node in ast.walk(tree):
        if not isinstance(node, ast.Call):
            continue
        callee = getattr(node.func, "id", None) or getattr(node.func, "attr", None)
        if callee != "HTTPException":
            continue
        for keyword in node.keywords:
            if keyword.arg == "detail":
                found.extend(render([keyword.value]))
    return found


def _authored_details() -> list[str]:
    """Every string an ``HTTPException`` detail can take, outside the tests."""
    import ast
    import pathlib

    root = pathlib.Path(__file__).resolve().parents[1]
    found: list[str] = []
    for path in root.rglob("*.py"):
        if "tests" in path.parts or path.name.startswith("test_"):
            continue
        tree = ast.parse(path.read_text(), filename=str(path))
        found.extend(_authored_values(tree))
    return found


def test_every_translation_pattern_matches_an_authored_detail() -> None:
    """A pattern no authored message can produce is dead weight that hides a
    drifted source string, which would silently fall back to English."""
    details = _authored_details()

    unmatched = [
        pattern.pattern
        for pattern, _template in i18n._PATTERNS
        if not any(pattern.match(detail) for detail in details)
    ]

    assert details, "the sweep found no authored details"
    assert unmatched == []


def test_every_authored_detail_is_translated() -> None:
    """No authored detail may fall through to English in a Chinese response.

    ``str(exc)`` pass-throughs are calls, not authored strings, and so never
    reach this check.
    """
    untranslated = sorted(
        {
            detail
            for detail in _authored_details()
            if i18n.tr(detail, i18n.ZH_CN) == detail
        }
    )

    assert untranslated == []


def _constant_value(tree, name: str) -> str | None:
    """The string a module-level assignment gives *name*, if it is a literal."""
    import ast

    for node in tree.body:
        if (
            isinstance(node, ast.Assign)
            and len(node.targets) == 1
            and isinstance(node.targets[0], ast.Name)
            and node.targets[0].id == name
        ):
            try:
                value = ast.literal_eval(node.value)
            except ValueError:
                return None
            if isinstance(value, str):
                return value
    return None
