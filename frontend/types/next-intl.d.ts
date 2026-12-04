// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import type { Locale } from '@/i18n/config';
import type enMessages from '@/i18n/messages/en';

declare module 'next-intl' {
	interface AppConfig {
		Locale: Locale;
		Messages: typeof enMessages;
	}
}
