// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

'use client';

import { useTranslations } from 'next-intl';
import { EMBED_DIMENSIONS } from '@/lib/modelConfig';

/** The `Settings.models.errors` leaves that a failing request can produce. */
const ERROR_KEYS = [
	'bodyMustBeJson',
	'invalidBody',
	'duplicateProvider',
	'providerNotFound',
	'kindMismatch',
	'embedDimensions',
	'testFailed',
	'saveFailed',
] as const;

type ErrorKey = (typeof ERROR_KEYS)[number];

const isErrorKey = (code: string): code is ErrorKey =>
	(ERROR_KEYS as readonly string[]).includes(code);

/**
 * Translate a failure from the model-configuration routes.
 *
 * Those routes answer with a stable code (`embedDimensions`, `kindMismatch`, …)
 * rather than a sentence, so the message belongs to the page. Anything else —
 * a network failure, an unparseable body — is reported as a generic save error
 * instead of leaking a code at the admin.
 */
export const useModelConfigErrorMessage = () => {
	const t = useTranslations('Settings.models.errors');
	return (error: unknown): string => {
		const code = error instanceof Error ? error.message : '';
		return isErrorKey(code) ? t(code, { dimensions: EMBED_DIMENSIONS }) : t('saveFailed');
	};
};
