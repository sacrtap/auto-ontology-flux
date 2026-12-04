// SPDX-FileCopyrightText: Copyright (c) 2024-2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { Icon, IconName } from '@/common/icons';
import { TermsLoadingSkeleton, TermsView } from '@/components/termsPage';

/**
 * The header is drawn here, in the server fallback, so a term opened by link
 * shows its page frame while the client view is still resolving. It reads the
 * request locale on the server, which is why the copy comes from
 * `getTranslations` rather than from the client provider.
 */
export default async function TermsPage() {
	const t = await getTranslations('Terms');

	return (
		<Suspense
			fallback={
				<div className="flex h-full w-full flex-col bg-surface-default dark:bg-zinc-950">
					<header className="flex items-center gap-3 border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
						<Icon name={IconName.Terms} className="h-5 w-5 text-body" />
						<h1 className="text-xl font-semibold text-heading">{t('title')}</h1>
					</header>
					<div className="flex-1 px-6 py-6">
						<TermsLoadingSkeleton />
					</div>
				</div>
			}
		>
			<TermsView />
		</Suspense>
	);
}
