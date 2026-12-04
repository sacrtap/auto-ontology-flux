// SPDX-FileCopyrightText: Copyright (c) 2024-2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import dayjs from 'dayjs';
import 'dayjs/locale/zh-cn';

import type { Locale } from '@/i18n/config';

export type DateInput = string | number | Date;

/**
 * Format a date in the active language.
 *
 * `MMM`/`MMMM` follow the locale; numeric tokens such as `YYYYMMDD-HHmm`
 * (used in download filenames) are unaffected. The default remains English so
 * a caller that never passes a locale renders exactly what it did before.
 */
export const formatDate = (
	value: DateInput,
	format = 'MMM DD YYYY',
	locale: Locale | string = 'en',
): string =>
	dayjs(value)
		.locale(locale === 'zh-CN' ? 'zh-cn' : 'en')
		.format(format);
