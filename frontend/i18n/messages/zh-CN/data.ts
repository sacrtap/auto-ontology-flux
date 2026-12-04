// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import type enMessages from '../en/data';

const messages: typeof enMessages = {
	Data: {
		title: '数据',
		nodeKinds: {
			database: '数据库',
			schema: '模式',
			baseTable: '基础表',
			view: '视图',
			materializedView: '物化视图',
			column: '列',
		},
		treeAria: '数据源树',
		loadFailed: '加载数据库失败',
		errorTitle: '无法加载数据库',
		loadingAria: '正在加载数据库',
		loadingWorkspaceAria: '正在加载数据工作区',
		noDatabases: '未找到数据库',
		panelAria: '数据源树',
		expandAria: '展开浏览器',
		collapseAria: '收起浏览器',
		noFocusedNode: '未选择目录节点',
		saveFailed: '保存更改失败',
		certificationFailed: '更新认证失败',
		focus: {
			loading: '正在加载…',
			loadingDetails: '正在加载目录详情…',
			catalog: '目录',
			noDatabases: '还没有可用的数据库。',
			chooseDatabase: '在树中选择一个数据库，或从下表中选择一个。',
			allData: '所有数据',
			description: '描述',
			information: '信息',
			database: '数据库',
			schema: '模式',
			table: '表',
			column: '列',
			schemas: '模式',
			tables: '表',
			columns: '列',
			name: '名称',
			type: '类型',
			dataType: '数据类型',
			position: '位置',
			certification: '认证',
			sampleValues: '示例值',
			tags: '标签',
			tableOwner: '表负责人',
			databasesCount: '数据库 ({count})',
			schemasCount: '模式 ({count})',
			tablesCount: '表 ({count})',
			columnsCount: '列 ({count})',
			sampleValuesReadOnlyTyped:
				'{type} 类型的列示例值为只读 — 只有文本类型的列（text、varchar、json 等）可以编辑。',
			sampleValuesReadOnlyUntyped:
				'未声明类型的列示例值为只读 — 只有文本类型的列（text、varchar、json 等）可以编辑。',
		},
	},
};

export default messages;
