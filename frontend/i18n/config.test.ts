// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';

import { matchLocale } from './config';

describe('matchLocale', () => {
	it('maps Chinese variants to Simplified Chinese', () => {
		expect(matchLocale('zh')).toBe('zh-CN');
		expect(matchLocale('zh-CN')).toBe('zh-CN');
		expect(matchLocale('zh-Hans')).toBe('zh-CN');
		expect(matchLocale('zh-Hans-CN,zh;q=0.9')).toBe('zh-CN');
	});

	it('does not guess traditional Chinese', () => {
		expect(matchLocale('zh-TW')).toBe('en');
		expect(matchLocale('zh-Hant')).toBe('en');
		expect(matchLocale('zh-Hant-TW,zh-TW;q=0.9')).toBe('en');
	});

	it('maps English variants to English', () => {
		expect(matchLocale('en-US,en;q=0.9')).toBe('en');
		expect(matchLocale('en-GB')).toBe('en');
	});

	it('respects quality values rather than header order', () => {
		expect(matchLocale('en;q=0.4,zh-CN;q=0.9')).toBe('zh-CN');
		expect(matchLocale('zh-CN;q=0.2,en;q=0.8')).toBe('en');
	});

	it('falls back to English for missing, malformed, or unsupported headers', () => {
		expect(matchLocale(null)).toBe('en');
		expect(matchLocale(undefined)).toBe('en');
		expect(matchLocale('')).toBe('en');
		expect(matchLocale('*')).toBe('en');
		expect(matchLocale('de-DE,fr;q=0.8')).toBe('en');
		expect(matchLocale('zh-CN;q=bogus')).toBe('zh-CN');
		expect(matchLocale('zh-CN;q=0')).toBe('en');
		expect(matchLocale('zh-CN;q=0,en;q=0.5')).toBe('en');
	});
});
