// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/** Locales the app ships. Order matters only for the default choice. */
export const LOCALES = ['en', 'zh-CN'] as const;

export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = 'en';

/** Preference cookie. Readable by the browser so API calls can forward it. */
export const LOCALE_COOKIE = 'NEXT_LOCALE';

export const isLocale = (value: string | null | undefined): value is Locale =>
	value === 'en' || value === 'zh-CN';

/**
 * Simplified Chinese tags. Traditional-script tags (`zh-TW`, `zh-Hant`) are
 * deliberately absent: the app ships no traditional catalog, and answering
 * with Simplified Chinese would guess at the reader's script.
 */
const SIMPLIFIED_CHINESE_TAGS = new Set(['zh', 'zh-cn', 'zh-hans', 'zh-sg']);

/** Map one `Accept-Language` tag to a supported locale, if any. */
const toSupported = (tag: string): Locale | null => {
	const normalized = tag.trim().toLowerCase();
	if (
		SIMPLIFIED_CHINESE_TAGS.has(normalized) ||
		normalized.startsWith('zh-hans-')
	) {
		return 'zh-CN';
	}
	if (normalized === 'en' || normalized.startsWith('en-')) return 'en';
	return null;
};

/**
 * Pick the first supported language from an `Accept-Language` header.
 *
 * Quality values are respected; ties keep header order. A missing, malformed,
 * or unsupported header falls back to {@link DEFAULT_LOCALE}, so negotiation
 * can never fail a request.
 */
export const matchLocale = (acceptLanguage: string | null | undefined): Locale => {
	if (!acceptLanguage) return DEFAULT_LOCALE;

	const ranked = acceptLanguage
		.split(',')
		.map((part, index) => {
			const [tag, ...params] = part.trim().split(';');
			const qualityParam = params
				.map((param) => param.trim())
				.find((param) => param.toLowerCase().startsWith('q='));
			const quality = qualityParam ? Number.parseFloat(qualityParam.slice(2)) : 1;
			return { tag, quality: Number.isFinite(quality) ? quality : 1, index };
		})
		.filter(({ tag, quality }) => tag.length > 0 && tag !== '*' && quality > 0)
		.sort((left, right) => right.quality - left.quality || left.index - right.index);

	for (const { tag } of ranked) {
		const locale = toSupported(tag);
		if (locale) return locale;
	}

	return DEFAULT_LOCALE;
};
