// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import type { Locale } from '../config';
import en from './en';
import zhCN from './zh-CN';

/**
 * Catalogs by locale. `en` defines the shape; `zh-CN` is typed against it, so
 * a namespace added to one without the other fails the build.
 */
export const messages: Record<Locale, typeof en> = {
	en,
	'zh-CN': zhCN,
};
