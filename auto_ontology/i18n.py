# SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
# All rights reserved.
# SPDX-License-Identifier: Apache-2.0

"""Backend language support: locale negotiation and the English → Chinese catalog.

The web app has exactly two locales, English and Simplified Chinese. Error
responses negotiate the locale from ``Accept-Language``; the chat pipeline runs
in a subprocess, so a request-scoped ContextVar cannot reach it — the chat
request carries the chosen language explicitly (``ChatRequest.language``) and
this module turns either source into the text a user reads.

English is the source of truth: :func:`tr` formats an English template exactly
as an f-string would and only looks a translation up for Chinese, so an English
deployment sees byte-identical text to before this module existed. Anything
without a translation — upstream ``str(exc)`` text above all — stays English.

The authored messages are catalogued two ways, because two callers see them at
different points:

* :data:`_TRANSLATIONS` and :data:`_TEMPLATES` are keyed by the English source
  string, for the backend code that authors a message and translates it while
  building it.
* :data:`_PATTERNS` match an already-rendered English ``detail``, because the
  HTTP exception handler only ever sees the finished string. One pattern per
  authored f-string; a source message that drifts from its pattern simply falls
  back to English rather than mistranslating.
"""

from __future__ import annotations

import re
from collections.abc import Mapping

#: Every locale the app speaks. ``DEFAULT_LOCALE`` is also the fallback for an
#: unknown or missing value (requirement R1).
ENGLISH = "en"
ZH_CN = "zh-CN"
DEFAULT_LOCALE = ENGLISH
LOCALES = (ENGLISH, ZH_CN)

# ``zh-TW`` and other traditional-script tags are deliberately absent: the app
# has no traditional Chinese catalog, and answering with Simplified Chinese
# would be a guess about the reader rather than a service to them.
_ZH_LANGUAGE_TAGS = frozenset({"zh", "zh-cn", "zh-hans", "zh-sg"})


def supported_locale(value: str | None) -> str | None:
    """The canonical form of *value* when it names a locale we speak, else None.

    Case-insensitive, and accepts the plain and region-qualified spellings a
    browser sends (``zh``, ``zh-Hans``, ``en-US``).
    """
    if not value:
        return None
    tag = str(value).strip().lower()
    if not tag:
        return None
    if tag in _ZH_LANGUAGE_TAGS or tag.startswith("zh-hans-"):
        return ZH_CN
    if tag == ENGLISH or tag.startswith(f"{ENGLISH}-"):
        return ENGLISH
    return None


def normalize_language(value: str | None) -> str:
    """*value* as a supported locale, falling back to English."""
    return supported_locale(value) or DEFAULT_LOCALE


def locale_from_header(header: str | None) -> str:
    """The best supported locale in an ``Accept-Language`` header, else English.

    Quality values are honoured, so ``zh-CN;q=0.4, en;q=0.9`` is English. A tag
    with ``q=0`` is not acceptable, and an unsupported tag never wins over a
    later supported one.
    """
    best = DEFAULT_LOCALE
    best_quality = 0.0
    for item in (header or "").split(","):
        tag, _, params = item.partition(";")
        locale = supported_locale(tag)
        if locale is None:
            continue
        quality = _quality(params)
        if quality > best_quality:
            best = locale
            best_quality = quality
    return best


def _quality(params: str) -> float:
    """The ``q`` weight in one ``Accept-Language`` item; 1.0 when unset."""
    for param in params.split(";"):
        key, _, raw = param.partition("=")
        if key.strip().lower() != "q":
            continue
        try:
            return float(raw.strip())
        except ValueError:
            return 1.0
    return 1.0


def _format(template: str, params: Mapping[str, object]) -> str:
    """*template* with *params*, exactly as an f-string would render it.

    A template with fields the caller did not supply stays as written rather
    than raising: a translation is never worth a failed request.
    """
    if not params:
        return template
    try:
        return template.format(**params)
    except (KeyError, IndexError, ValueError):
        return template


def tr(en_text: str, language: str | None = None, **params: object) -> str:
    """*en_text* in *language*; the English text itself when there is no translation.

    *en_text* is a plain message or a ``str.format`` template whose fields are
    passed by keyword. English returns it formatted and nothing else, so an
    English deployment reads exactly what an f-string produced before. Chinese
    is looked up by the template itself first (the author is translating a
    message it is still building), then by the rendered string (the exception
    handler only has the rendered ``detail``), and finally by the authored
    patterns.
    """
    english = _format(en_text, params)
    if normalize_language(language) == DEFAULT_LOCALE:
        return english

    template = _TEMPLATES.get(en_text)
    if template is not None:
        return _format(template, params)

    exact = _TRANSLATIONS.get(english)
    if exact is not None:
        return exact

    for pattern, zh_template in _PATTERNS:
        match = pattern.match(english)
        if match is not None:
            return _format(zh_template, match.groupdict())
    return english


# Authored messages with no variable part. Keyed exactly as written in the code
# that raises them, so the regex catalog stays a fallback rather than a guess.
_TRANSLATIONS: dict[str, str] = {
    "NVIDIA_API_KEY is not set": "NVIDIA_API_KEY 未设置",
    "Invalid JSON body": "JSON 请求体无效",
    "Conversation in progress": "对话正在进行中",
    "A connection is configured to authenticate as the signed-in user, but the "
    "request carried no SSO bearer token.": (
        "有一个连接被配置为以当前登录用户的身份认证，但请求未携带 SSO 持有者令牌。"
    ),
    "Conversation not found": "对话不存在",
    "Conversation storage unavailable": "对话存储不可用",
    "Connection not found": "连接不存在",
    "Authenticated conversation required": "需要已认证的对话",
    "Authenticated user required": "需要已认证的用户",
    "Provide YAML as a multipart 'file' upload or raw request body": (
        "请通过 multipart 'file' 上传或原始请求体提供 YAML"
    ),
    "YAML must be UTF-8": "YAML 必须为 UTF-8 编码",
    "You do not have permission to edit this": "你没有编辑此内容的权限",
    "Only admins can perform this action": "只有管理员可以执行此操作",
    "Rule name is required": "规则名称不能为空",
    "A rule must apply at least one tag": "规则必须至少应用一个标签",
    "A rule must be attributed to a user": "规则必须归属于某个用户",
    "No SqlAttribute fields to update": "没有可更新的 SqlAttribute 字段",
    "SQL attribute name cannot be blank": "SQL 属性名称不能为空",
    "No ColumnAttribute fields to update": "没有可更新的 ColumnAttribute 字段",
    "Column attribute name cannot be blank": "列属性名称不能为空",
    "ColumnAttribute not found": "ColumnAttribute 不存在",
    "No Term fields to update": "没有可更新的 Term 字段",
    "Term name cannot be blank": "术语名称不能为空",
    "Term not found": "术语不存在",
    "Tag name is required": "标签名称不能为空",
    "Group name is required": "用户组名称不能为空",
    "Role must be admin or viewer": "角色必须是 admin 或 viewer",
    "User id is required": "用户 ID 不能为空",
    "Zone name is required": "区域名称不能为空",
    "The semantic layer hasn't been created yet, so I can't answer questions. "
    "Enable semantic compilation to build it.": (
        "语义层尚未创建，因此我无法回答问题。启用语义编译来构建它。"
    ),
    # Generated by the agent pipeline for the user, not by a route.
    "I couldn't write a query that answers this question from the data I could "
    "find. Try rephrasing it, or name the table or measure you mean.": (
        "我无法根据能找到的数据写出回答这个问题的查询。请换一种说法，或指出你指的是哪张表、哪个指标。"
    ),
    "No assumptions were needed beyond what the question states.": (
        "除问题本身所述内容外，无需额外假设。"
    ),
    "Here is the result of the query.": "以下是查询结果。",
    # One line per tool call, shown in the thinking bubble.
    "Running a query to check the data.": "正在运行查询以检查数据。",
    "Predicting with KumoRFM.": "正在使用 KumoRFM 进行预测。",
    "Answering from what is recorded, without a query.": (
        "基于已记录的信息作答，不运行查询。"
    ),
    "Submitting the final query.": "正在提交最终查询。",
    # The stand-in for an empty retrieval query in a thought.
    "everything": "全部",
    "SQL can't be constructed from the data.": "无法根据这些数据构造 SQL。",
    "SQL can't be constructed.": "无法构造 SQL。",
}

# Authored templates the backend renders itself with :func:`tr`, keyed by the
# English source the code passes in.
_TEMPLATES: dict[str, str] = {
    "Agent stream failed: {error}": "Agent 流式响应失败：{error}",
    "Agent failed after {node}: {error}": "Agent 在 {node} 之后失败：{error}",
    "Agent failed: {error}": "Agent 失败：{error}",
    "Looking up the catalog: {query}": "正在查询目录：{query}",
    "Looking through past conversations: {query}": "正在查阅历史对话：{query}",
    "Searching for: {query}": "正在检索：{query}",
    "Reading turn {turn} of {conversation}.": "正在阅读 {conversation} 的第 {turn} 轮对话。",
    "Searching a saved result for: {pattern}": "正在已保存的结果中查找：{pattern}",
}


def _pattern(source: str) -> re.Pattern[str]:
    return re.compile(source)


# Rendered English details, one pattern per authored f-string. Placeholders are
# kept verbatim: an identifier, a table name or a number reads the same in
# either language and translating one would corrupt it.
_PATTERNS: tuple[tuple[re.Pattern[str], str], ...] = (
    (
        _pattern(r"^target_db (?P<target_db>.+) does not match a catalog database "
                 r"UUID or name\.$"),
        "target_db {target_db} 与目录中的数据库 UUID 或名称不匹配。",
    ),
    (
        _pattern(r"^Connection test failed: (?P<error>.*)$"),
        "连接测试失败：{error}",
    ),
    (
        _pattern(r"^Failed to create connection: (?P<error>.*)$"),
        "创建连接失败：{error}",
    ),
    (
        _pattern(r"^Failed to update connection: (?P<error>.*)$"),
        "更新连接失败：{error}",
    ),
    (
        _pattern(r"^Failed to delete connection: (?P<error>.*)$"),
        "删除连接失败：{error}",
    ),
    (
        _pattern(r"^CustomAnalysis (?P<analysis_id>.+) not found$"),
        "CustomAnalysis {analysis_id} 不存在",
    ),
    (
        _pattern(r"^PqlAnalysis (?P<analysis_id>.+) not found$"),
        "PqlAnalysis {analysis_id} 不存在",
    ),
    (
        _pattern(r"^Cannot express this model as Apache Ossie YAML: (?P<error>.*)$"),
        "无法将此模型表示为 Apache Ossie YAML：{error}",
    ),
    (
        _pattern(r"^Cannot read this file as Apache Ossie YAML: (?P<error>.*)$"),
        "无法将此文件读取为 Apache Ossie YAML：{error}",
    ),
    (
        _pattern(r"^Rule search term must be at least (?P<min_length>.+) characters$"),
        "规则搜索词至少需要 {min_length} 个字符",
    ),
    (
        _pattern(r"^Rule search term must hold something searchable; "
                 r"(?P<term>.+) is only separators$"),
        "规则搜索词必须包含可搜索的内容；{term} 只有分隔符",
    ),
    (
        _pattern(r"^Unsupported text match option (?P<option>.+); expected "
                 r"(?P<expected>.+)$"),
        "不支持的文本匹配选项 {option}；应为 {expected}",
    ),
    (
        _pattern(r"^A rule cannot filter on (?P<value>.+): applying its tags would "
                 r"empty its own match, and every later pass would remove and "
                 r"rewrite the labels it just applied$"),
        "规则不能按 {value} 过滤：应用其标签会清空自身匹配，之后每一轮都会删除并重写它刚刚应用的标签",
    ),
    (
        _pattern(r"^Tag (?P<tag_id>.+) not found$"),
        "标签 {tag_id} 不存在",
    ),
    (
        _pattern(r"^Rule (?P<rule_id>.+) not found$"),
        "规则 {rule_id} 不存在",
    ),
    (
        _pattern(r"^SqlAttribute (?P<attr_id>.+) not found$"),
        "SqlAttribute {attr_id} 不存在",
    ),
    # The tag-attach path names whichever side is missing; the target kind is
    # the API's enum value, which reads the same in both languages.
    (
        _pattern(r"^(?P<target_type>table|column|term|column_attribute|"
                 r"sql_attribute) (?P<item_id>.+) not found$"),
        "{target_type} {item_id} 不存在",
    ),
    (
        _pattern(r"^Tag name must be at most (?P<max_length>.+) characters$"),
        "标签名称最多 {max_length} 个字符",
    ),
    # The two verbs the router passes today, named so the sentence reads as
    # Chinese; anything new falls through to the generic form below.
    (
        _pattern(r"^The (?P<tag_name>.+?) tag is managed by the system and cannot "
                 r"be renamed$"),
        "标签 {tag_name} 由系统管理，无法重命名",
    ),
    (
        _pattern(r"^The (?P<tag_name>.+?) tag is managed by the system and cannot "
                 r"be deleted$"),
        "标签 {tag_name} 由系统管理，无法删除",
    ),
    (
        _pattern(r"^The (?P<tag_name>.+?) tag is managed by the system and cannot "
                 r"be (?P<action>.+)$"),
        "标签 {tag_name} 由系统管理，无法{action}",
    ),
    (
        _pattern(
            r"^Tag (?P<tag_id>.+?) is not on (?P<target_type>\S+) "
            r"(?P<item_id>.+)$"
        ),
        "标签 {tag_id} 未应用于 {target_type} {item_id}",
    ),
    (
        _pattern(r"^Group name must be at most (?P<max_length>.+) characters$"),
        "用户组名称最多 {max_length} 个字符",
    ),
    (
        _pattern(r"^Group color must be one of: (?P<allowed>.+)$"),
        "用户组颜色必须是以下之一：{allowed}",
    ),
    (
        _pattern(r"^Group (?P<group_id>.+) not found$"),
        "用户组 {group_id} 不存在",
    ),
    (
        _pattern(r"^Zone (?P<zone_id>.+) not found$"),
        "区域 {zone_id} 不存在",
    ),
)


__all__ = [
    "DEFAULT_LOCALE",
    "ENGLISH",
    "LOCALES",
    "ZH_CN",
    "locale_from_header",
    "normalize_language",
    "supported_locale",
    "tr",
]