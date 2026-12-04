// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import type enMessages from '../en/apiErrors';

// Typed against the English catalog, so a missing or extra key fails `tsc`.
const messages: typeof enMessages = {
	ApiErrors: {
		// Shared request-shape validation.
		jsonBodyRequired: '需要 JSON 请求体。',
		bodyMustBeJson: '请求体必须是 JSON。',
		enabledMustBeBoolean: '`enabled` 必须是布尔值。',
		forbidden: '禁止访问',

		// Conversations.
		conversationNotFound: '会话不存在',

		// API tokens.
		tokenNameRequired: '令牌名称不能为空。',
		tokenNameTooLong: '令牌名称最多 {max} 个字符。',
		expiresInDaysMustBeNumber: 'expires_in_days 必须是数字。',
		expiresInDaysOutOfRange: 'expires_in_days 必须在 {min} 到 {max} 之间。',
		sessionRequiredForTokenManagement: 'API 令牌必须通过已登录的会话管理，不能使用 API 令牌。',

		// Configuration toggles.
		timeoutMustBeWholeSecondsRange: '超时时间必须是 {min} 到 {max} 之间的整数秒。',

		// Custom prompts.
		customPromptNotFound: '自定义提示词不存在',

		// Invitations and password resets.
		invitationInvalidOrExpired: '此邀请无效或已过期。',
		invitationNotFound: '邀请不存在。',
		passwordRequired: '密码不能为空。',
		userIdRequired: '用户 ID 不能为空。',
		validEmailRequired: '需要有效的电子邮件地址。',
		roleMustBeAdminOrViewer: '角色必须是管理员或查看者。',
		passwordTooShort: '密码长度至少为 {min} 个字符。',
		passwordTooLong: '密码长度最多为 {max} 个字符。',
		inviteEmailConflict: '该电子邮件地址的用户已存在。',
		cannotResetOwnPassword: '不能通过此方式重置你自己的密码。',
		userNotFound: '用户不存在。',

		// SSO discovery.
		missingIssuerParameter: '缺少 "issuer" 查询参数。',
		invalidIssuerUrl: '无效的 issuer URL。',
		issuerMustUseHttps: 'issuer 必须使用 https。',
		discoveryRequestFailed: '发现请求失败（HTTP {status}）。',
		discoveryRequestTimedOut: '发现请求超时。',
		discoveryEndpointUnreachable: '无法连接发现端点。',
		discoveryDocumentMissing: '发现文档缺少 "{key}"。',

		// Chat proxy.
		missingConversationId: '缺少 conversation_id',
		backendConnectionFailed: '后端连接失败',
		upstreamRespondedWith: '上游返回了 {status}',
		upstreamCancelRequestFailed: '上游取消请求失败',
		upstreamWatchRequestFailed: '上游监视请求失败',
	},
};

export default messages;
