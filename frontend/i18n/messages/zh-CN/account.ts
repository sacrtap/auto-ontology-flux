// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import type enMessages from '../en/account';

const messages: typeof enMessages = {
	Account: {
		meta: {
			title: '账户',
		},
		apiTokens: {
			metaTitle: 'API 令牌',
			title: 'API 令牌',
			description:
				'无需登录即可从脚本调用 Auto Ontology API。令牌代表你本人 — 它能做的恰好是你的账号能做的事，不会更多。',
			newToken: '新建令牌',
			copyTitle: '立即复制你的令牌',
			copyDescription:
				'Auto Ontology 仅存储其哈希值，因此这是唯一一次可以显示它。请将其作为 <code>x-api-key</code> 请求头发送。',
			done: '完成',
			loading: '正在加载…',
			emptyTitle: '尚无 API 令牌',
			emptyDescription: '创建一个令牌，用于向 Auto Ontology API 验证脚本和定时任务。',
			columns: {
				name: '名称',
				token: '令牌',
				created: '创建时间',
				lastUsed: '上次使用',
				expires: '到期时间',
				actions: '操作',
			},
			unnamed: '未命名',
			never: '永不',
			revokeAria: '撤销{name}',
			revokeFallback: '令牌',
			createTitle: '新建 API 令牌',
			name: '名称',
			namePlaceholder: 'nightly-report 脚本',
			expires: '到期时间',
			expiry: {
				never: '永不',
				days30: '30 天',
				days90: '90 天',
				year1: '1 年',
			},
			createError: '请为令牌命名，以便日后识别。',
			loadFailed: '加载 API 令牌失败。',
			createFailed: '创建令牌失败。',
			revokeFailed: '撤销令牌失败。',
			cancel: '取消',
			create: '创建令牌',
			creating: '正在创建…',
			revokeTitle: '撤销令牌',
			revokeMessage:
				'任何使用 <strong>{name}</strong> 的脚本都会立即停止工作。此操作无法撤销。',
			revokeFallbackName: '此令牌',
			revoke: '撤销',
			actionsLabel: '操作',
		},
	},
};

export default messages;
