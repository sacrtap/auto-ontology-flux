// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

'use client';

import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useTransition } from 'react';

import { setLocale } from '@/i18n/actions';
import type { Locale } from '@/i18n/config';

/**
 * The language item an account menu can render, shaped for `PopoverMenu`.
 *
 * The label names the language the click switches *to*, in that language:
 * "中文" while English is active, "English" while Chinese is.
 */
export const useLocaleMenuItem = () => {
	const locale = useLocale();
	const t = useTranslations('Common.language');
	const router = useRouter();
	const [pending, startTransition] = useTransition();

	const nextLocale: Locale = locale === 'zh-CN' ? 'en' : 'zh-CN';
	const label = nextLocale === 'zh-CN' ? t('chinese') : t('english');

	const onSelect = () => {
		startTransition(async () => {
			await setLocale(nextLocale);
			// The action revalidates the layout; refreshing here swaps the
			// client provider's messages without reloading the page.
			router.refresh();
		});
	};

	return { label, onSelect, disabled: pending };
};

/**
 * Compact language toggle for screens that render outside the app chrome
 * (login, invitation, OAuth consent).
 */
export const LocaleSwitcher = () => {
	const t = useTranslations('Common.language');
	const { label, onSelect, disabled } = useLocaleMenuItem();

	return (
		<button
			type="button"
			onClick={onSelect}
			disabled={disabled}
			aria-label={t('switchTo')}
			title={t('switchTo')}
			className="rounded-md border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-body transition-colors hover:bg-zinc-50 disabled:cursor-wait disabled:opacity-60 dark:border-zinc-700 dark:hover:bg-zinc-800"
		>
			{label}
		</button>
	);
};
