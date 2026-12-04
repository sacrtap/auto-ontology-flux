// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';

import { isLocale, LOCALE_COOKIE } from './config';

/**
 * Store the viewer's language preference.
 *
 * A Server Action is the only place a cookie may be written outside a Route
 * Handler. Revalidating the root layout is what makes the Server Component
 * tree and the client message provider pick the new locale up on the same
 * navigation; the caller refreshes the router afterwards.
 */
export async function setLocale(locale: string): Promise<void> {
	if (!isLocale(locale)) return;

	(await cookies()).set(LOCALE_COOKIE, locale, {
		path: '/',
		maxAge: 60 * 60 * 24 * 365,
		sameSite: 'lax',
	});

	revalidatePath('/', 'layout');
}
