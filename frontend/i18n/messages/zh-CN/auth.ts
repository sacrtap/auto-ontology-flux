// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import type enMessages from '../en/auth';

const messages: typeof enMessages = {
	Auth: {
		login: {
			loading: '正在加载登录选项',
			email: '邮箱',
			password: '密码',
			signIn: '登录',
			signingIn: '正在登录…',
			signInWithSso: '使用 SSO 登录',
			signInWithPassword: '使用密码登录',
			backToSso: '返回 SSO',
			invalidCredentials: '邮箱或密码无效。',
			emailNotVerified: '请先验证您的邮箱地址，然后再登录。',
			tooManyAttempts: '登录尝试次数过多，请稍后再试。',
		},
		invite: {
			invalid: '此邀请无效或已过期。',
			email: '邮箱',
			password: '密码',
			confirmPassword: '确认密码',
			passwordsDoNotMatch: '两次输入的密码不一致。',
			passwordTooShort: '密码长度至少为 {min} 个字符。',
			passwordTooLong: '密码长度不得超过 {max} 个字符。',
			couldNotAccept: '无法接受该邀请。',
			resetIntro: '为 <b>{email}</b> 设置新密码。',
			createIntro: '为 <b>{email}</b> 设置密码以完成加入。',
			savePassword: '保存密码',
			createPassword: '创建密码',
			saving: '正在保存…',
			passwordUpdated: '密码已更新。请登录以继续。',
			accountCreated: '账户已创建。请登录以继续。',
			signIn: '登录',
		},
		oauth: {
			thankYou: '谢谢',
			success: '身份验证成功。您可以关闭此页面。',
			cancelledTitle: '授权已取消',
			cancelledBody: '您可以关闭此页面，并返回到发起登录的应用程序。',
			consentTitle: '授权 MCP 访问',
			consentBody: '{clientId} 请求以您的账户身份访问 Auto Ontology。',
			defaultClient: '该 MCP 客户端',
			requestedAccess: '请求的访问权限',
			cancel: '取消',
			authorize: '授权',
			authorizing: '正在授权…',
			couldNotComplete: '无法完成授权。',
			missingCallback: '缺少回调地址。',
			invalidCallback: '回调地址无效。',
		},
		admin: {
			users: '用户',
			sso: '单点登录',
		},
	},
};

export default messages;
