// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';

import { formatDate } from './date';

describe('formatDate', () => {
	it('keeps the English default unchanged', () => {
		expect(formatDate('2024-01-15')).toBe('Jan 15 2024');
	});

	it('localizes month names for Chinese', () => {
		expect(formatDate('2024-01-15', 'MMM DD YYYY', 'zh-CN')).toBe('1月 15 2024');
	});

	it('leaves numeric filename formats locale-independent', () => {
		expect(formatDate('2024-01-15T09:05:00', 'YYYYMMDD-HHmm', 'zh-CN')).toBe('20240115-0905');
	});
});
