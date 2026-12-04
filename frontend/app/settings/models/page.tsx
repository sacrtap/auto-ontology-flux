// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { requireAdmin } from '@/auth/auth-guards';
import { ModelSettingsView } from './ModelSettingsView';

export const generateMetadata = async (): Promise<Metadata> => {
	const t = await getTranslations('Settings.meta');
	return { title: t('modelsTitle') };
};

const ModelSettingsPage = async () => {
	// The section layout already gates this, but the page is reachable on its
	// own and the API routes re-check per request; keep the page itself honest.
	await requireAdmin();
	return <ModelSettingsView />;
};

export default ModelSettingsPage;
