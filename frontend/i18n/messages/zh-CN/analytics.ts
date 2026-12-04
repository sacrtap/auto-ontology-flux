// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import type enMessages from '../en/analytics';

const messages: typeof enMessages = {
	Analytics: {
		title: '分析',
		download: '下载',
		preparing: '正在准备下载…',
		loading: '正在加载分析',
		empty: {
			title: '还没有记录分析',
			description: '当您在对话中发送消息时，分析会自动记录。',
		},
		columns: {
			timestamp: '时间戳',
			user: '用户',
			source: '来源',
			question: '问题',
			reasoning: '推理',
			sql: 'SQL',
		},
		errors: {
			load: '加载分析失败',
			loadTitle: '无法加载分析',
			download: '下载分析失败',
			downloadTitle: '无法下载分析',
		},
	},
	Chart: {
		aria: '{type}图表：{title}',
		types: {
			bar: '柱状',
			hbar: '条形',
			line: '折线',
			area: '面积',
			groupedBar: '分组柱状',
			delta: '差值',
		},
		result: '结果',
		kpiAcrossAll: '全部 {count} 项',
		toolbar: {
			hideData: '隐藏数据',
			showData: '显示数据',
			csvTitle: '将图表数据下载为 CSV',
		},
		table: {
			regionAria: '图表数据',
			queryResults: '查询结果',
		},
		carousel: {
			previous: '上一张图表',
			next: '下一张图表',
		},
		truncation: '仅显示前 {shown} 项，共 {total} 项',
	},
};

export default messages;
