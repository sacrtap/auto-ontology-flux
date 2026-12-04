// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

'use client';

import { useLocale } from 'next-intl';
import { useCallback } from 'react';

import { formatDate, type DateInput } from '@/common/date';

/** `formatDate` bound to the active locale, for Client Components. */
export const useFormatDate = (): ((value: DateInput, format?: string) => string) => {
	const locale = useLocale();

	return useCallback(
		(value: DateInput, format?: string) => formatDate(value, format, locale),
		[locale],
	);
};
