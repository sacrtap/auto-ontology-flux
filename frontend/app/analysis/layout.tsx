// SPDX-FileCopyrightText: Copyright (c) 2024-2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { requireUser } from '@/auth/auth-guards';

export const generateMetadata = async (): Promise<Metadata> => {
	const t = await getTranslations('Analysis');
	return { title: t('pageTitle') };
};

export default async function AnalysisLayout({ children }: { children: React.ReactNode }) {
	await requireUser();
	return children;
}
