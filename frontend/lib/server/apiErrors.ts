// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Localized error responses for `app/api/**` route handlers.
//
// Route handlers run per request, so `getTranslations` resolves the locale from
// the `NEXT_LOCALE` cookie (or `Accept-Language`) exactly like the pages. Keys
// are checked against the English catalog, so a typo fails `tsc` instead of
// surfacing as a missing-message error at runtime.

import { NextResponse } from 'next/server';
import { getTranslations } from 'next-intl/server';
import type enApiErrors from '@/i18n/messages/en/apiErrors';

type Catalog = (typeof enApiErrors)['ApiErrors'];

/** Every dot-separated leaf key under the `ApiErrors` namespace. */
export type ApiErrorKey = {
	[K in keyof Catalog & string]: Catalog[K] extends string ? K : never;
}[keyof Catalog & string];

export type ApiErrorValues = Record<string, string | number>;

/** Resolve one message in the request locale. */
export const translateApiError = async (
	key: ApiErrorKey,
	values?: ApiErrorValues,
): Promise<string> => {
	const t = await getTranslations('ApiErrors');
	return t(key, values);
};

/** `{ error: message }` with the given status — the JSON shape these routes use. */
export const jsonApiError = async (
	status: number,
	key: ApiErrorKey,
	values?: ApiErrorValues,
): Promise<NextResponse> =>
	NextResponse.json({ error: await translateApiError(key, values) }, { status });

/** Plain-text error body with the given status. */
export const textApiError = async (
	status: number,
	key: ApiErrorKey,
	values?: ApiErrorValues,
	init?: Omit<ResponseInit, 'status'>,
): Promise<Response> => new Response(await translateApiError(key, values), { ...init, status });
