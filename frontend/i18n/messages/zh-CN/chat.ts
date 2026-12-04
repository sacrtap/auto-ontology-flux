// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import type enMessages from '../en/chat';

const messages: typeof enMessages = {
	Chat: {
		sidebar: {
			newChat: '新对话',
			toggleSidebar: '切换侧边栏',
			conversationOptions: '会话选项',
			loadingConversations: '正在加载会话',
			noConversations: '暂无会话',
			rename: '重命名',
			delete: '删除',
			deleteTitle: '删除会话',
			deleteMessage: '确定要删除此会话吗？此操作无法撤销。',
			untitled: '新对话',
		},
		input: {
			placeholder: '提出一个问题…',
			send: '发送消息',
			stop: '停止生成',
		},
		messageList: {
			loading: '正在加载消息',
			emptyTitle: '提出一个问题',
			emptyDescription: '输入自然语言问题，系统将搜索你的数据、构建 SQL 查询并返回结果。',
		},
		thinking: {
			agentName: 'Auto Ontology 智能体',
		},
		message: {
			queryResults: '查询结果',
			downloadCsv: '将查询结果下载为 CSV',
			raw: '原始',
			emptyValue: 'null',
		},
		semanticNotReady: {
			title: '语义层尚未就绪',
			description: '语义层尚未创建，因此我无法回答这些问题。',
		},
		table: {
			empty: '暂无数据',
		},
		view: {
			checkingSemanticLayer: '正在检查语义层',
			buildingCharts: '正在构建图表',
		},
		answer: {
			genericError: '出现了一些问题。请重试；如果问题仍然存在，请联系我们的支持团队',
		},
		transport: {
			serverResponded: '服务器返回了 {status}',
			connectionClosed: '在智能体完成之前连接已关闭。',
			unknownError: '未知错误',
		},
		metadata: {
			title: '对话',
		},
	},
};

export default messages;
