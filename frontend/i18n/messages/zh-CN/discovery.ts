// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import type enMessages from '../en/discovery';

const messages: typeof enMessages = {
	Discovery: {
		title: '发现',
		search: {
			placeholder: '搜索…',
			aria: '搜索 Auto Ontology',
		},
		actions: {
			apply: '应用',
			reset: '重置',
			tryAgain: '重试',
		},
		filters: {
			panelAria: '发现过滤器',
			expandAria: '展开过滤器',
			collapseAria: '收起过滤器',
			title: '过滤器',
			resetAll: '全部重置 ({count})',
			objects: '对象',
			tags: '标签',
			data: '数据',
			searchInDescription: '在描述中搜索',
			objectsAria: '按对象类型过滤',
			tagsAria: '按标签过滤',
			dataAria: '按数据库或模式过滤',
			descriptionAria: '在描述中搜索',
			filterBy: '过滤依据',
			selectAll: '全选',
			deselectAll: '取消全选',
			all: '全部',
			none: '无',
			selected: '已选 ({count})',
			filtered: '已过滤',
			blanks: '(空白)',
			searchTagsPlaceholder: '搜索标签…',
			searchTagsAria: '搜索标签',
			loadingTags: '正在加载标签…',
			noTags: '还没有标签',
			noTagMatch: '没有标签匹配此搜索',
			couldNotLoadTags: '无法加载标签',
			loadingDatabases: '正在加载数据库…',
			noDatabases: '未连接任何数据库',
			couldNotLoadDatabases: '无法加载数据库',
		},
		results: {
			errorTitle: '搜索不可用',
			noMatchesTitle: '没有结果匹配您的搜索',
			startTitle: '搜索 Auto Ontology',
			noMatchesDescription: '别放弃，再搜一次！',
			startDescription: '按名称、描述或同义词查找术语、属性、分析和目录对象。',
			requestFailed: '请求失败',
		},
		rules: {
			untaggedHint: '针对未打标签对象的搜索无法保存为规则',
			untaggableHint: '这些结果无法携带标签，因此无法从中保存规则',
			runFirst: '请先运行搜索再保存规则。',
			untagged: '针对未打标签对象的搜索无法保存为规则。',
			saveFailed: '保存规则失败。',
		},
		objectTypeTabs: {
			term: '术语',
			columnAttribute: '列属性',
			sqlAttribute: 'SQL 属性',
			analysis: '分析',
			pqlAnalysis: 'PQL 分析',
			database: '数据库',
			schema: '模式',
			table: '表',
			view: '视图',
			column: '列',
			tag: '标签',
		},
		countsUnavailable: '结果计数不可用。',
		limitBanner: '仅显示前 {limit} 条结果。请尝试过滤以获得更准确的结果。',
	},
};

export default messages;
