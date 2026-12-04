// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import type enMessages from '../en/analysis';

const messages: typeof enMessages = {
	Analysis: {
		pageTitle: '分析',
		title: {
			pql: 'PQL 分析',
			sql: '自定义分析',
		},
		createNew: '新建 {mode} 分析',
		search: {
			placeholder: '搜索 {mode} 分析…',
			aria: '搜索 {mode} 分析',
		},
		loadingAria: '正在加载 {mode} 分析',
		loadFailed: '加载 {mode} 分析失败',
		errorTitle: '无法加载 {mode} 分析',
		retry: '重试',
		empty: {
			noMatch: '没有 {mode} 分析匹配您的搜索',
			none: '还没有创建 {mode} 分析',
		},
		menu: {
			edit: '编辑',
			delete: '删除',
			actionsAria: '{name} 的操作',
		},
		modal: {
			editTitle: '编辑 {mode} 分析',
			createTitle: '新建 {mode} 分析',
			name: '名称',
			namePlaceholder: '{mode} 分析名称',
			description: '描述',
			descriptionPlaceholder: '添加简短描述',
			save: '保存',
			saving: '正在保存…',
			validateSql: '验证 SQL',
			validating: '正在验证…',
			pqlPlaceholder: 'PREDICT ...',
			sqlPlaceholder: 'SELECT ...',
		},
		delete: {
			title: '删除 {mode} 分析',
			message: '确定要删除 <b>{name}</b> 吗？此操作无法撤销。',
		},
		errors: {
			loadPql: '加载 PQL 分析失败',
			loadSql: '加载自定义分析失败',
			delete: '删除 {mode} 分析失败',
			update: '更新 {mode} 分析失败',
			create: '创建 {mode} 分析失败',
			validation: 'SQL 验证失败',
		},
		validation: {
			valid: 'SQL 有效。',
			failed: 'SQL 验证失败',
		},
	},
};

export default messages;
