// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { cookies, headers } from 'next/headers';
import { getRequestConfig } from 'next-intl/server';

import { isLocale, LOCALE_COOKIE, matchLocale } from './config';
import { messages } from './messages';

/**
 * Resolve the request locale: an explicit choice (cookie) wins over the
 * browser's `Accept-Language`, which wins over English. The result is read
 * again by `getLocale()` in Server Components and by the client provider, so
 * both sides render the same locale.
 */
export default getRequestConfig(async () => {
	const cookieLocale = (await cookies()).get(LOCALE_COOKIE)?.value;
	const locale = isLocale(cookieLocale)
		? cookieLocale
		: matchLocale((await headers()).get('accept-language'));

	return {
		locale,
		messages: messages[locale],
	};
});
