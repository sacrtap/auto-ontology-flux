// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import type enMessages from '../en/terms';

const messages: typeof enMessages = {
	Terms: {
		title: '业务词汇表',
		loading: '正在加载术语',
		search: {
			placeholder: '搜索术语…',
			aria: '搜索术语',
		},
		card: {
			tags: '标签',
			none: '无',
			noDescription: '无可用描述',
			columnAttributes: '列属性',
			sqlAttributes: 'SQL 属性',
			relatedTerms: '相关术语',
			zones: '区域',
		},
		list: {
			loadFailed: '加载术语失败',
			errorTitle: '无法加载术语',
			retry: '重试',
			noMatch: '没有术语匹配您的搜索',
			none: '还没有创建术语',
		},
		sections: {
			description: '描述',
			sampleValues: '示例值',
			synonyms: '同义词',
			entities: '实体',
			zones: '区域',
			relatedTerms: '相关术语',
			primaryColumn: '主列',
			referencedColumns: '引用的列',
			sql: 'SQL',
			tags: '标签',
			sampleValuesReadOnlyTyped:
				'{type} 类型的列示例值为只读 — 只有文本类型的列（text、varchar、json 等）可以编辑。',
			sampleValuesReadOnlyUntyped:
				'未声明类型的列示例值为只读 — 只有文本类型的列（text、varchar、json 等）可以编辑。',
		},
		columns: {
			attributeName: '属性名称',
			description: '描述',
			certification: '认证',
		},
		owners: {
			term: '术语负责人',
		},
		actions: {
			edit: '编辑',
			delete: '删除',
			createSqlAttribute: '新建 SQL 属性',
			save: '保存',
			saving: '正在保存…',
			create: '创建',
			creating: '正在创建…',
			validateSql: '验证 SQL',
			validating: '正在验证…',
		},
		aria: {
			edit: '编辑 {name}',
			delete: '删除 {name}',
		},
		notFound: {
			term: '未找到术语',
			sqlAttribute: '未找到 SQL 属性',
			columnAttribute: '未找到列属性',
		},
		tables: {
			sqlAttributesEmpty: 'SQL 属性不存在',
		},
		sqlCode: {
			title: 'SQL 代码',
			label: 'SQL 代码',
		},
		createSqlAttribute: {
			title: '新建 SQL 属性',
			name: '属性名称',
			namePlaceholder: '属性名称',
			description: '描述（可选）',
			descriptionPlaceholder: '添加描述',
		},
		deleteSqlAttribute: {
			title: '删除 SQL 属性',
			message: '确定要删除 <b>{name}</b> 吗？此操作无法撤销。',
		},
		validation: {
			valid: 'SQL 有效。',
			failed: 'SQL 验证失败',
		},
		errors: {
			updateCertification: '更新认证失败',
			createSqlAttribute: '创建 SQL 属性失败',
			deleteSqlAttribute: '删除 SQL 属性失败',
			updateSqlAttribute: '更新 SQL 属性失败',
			updateColumnAttribute: '更新列属性失败',
			updateTerm: '更新术语失败',
			saveSql: '保存 SQL 失败',
			sqlAttributeNotFound: '未找到 SQL 属性',
			sqlAttributeNameBlank: 'SQL 属性名称不能为空',
			columnAttributeNotFound: '未找到列属性',
			columnAttributeNameBlank: '列属性名称不能为空',
			termNotFound: '未找到术语',
			termNameBlank: '术语名称不能为空',
		},
	},
};

export default messages;
