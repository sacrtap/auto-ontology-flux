// SPDX-FileCopyrightText: Copyright (c) 2024-2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { signOut, useSession } from '@/auth/auth-client';
import { userCan } from '@/auth/permissions';
import { SelectButton } from '@/common/Button';
import { useLocaleMenuItem } from '@/common/LocaleSwitcher';
import { PopoverMenu } from '@/common/PopoverMenu';
import { Text } from '@/common/Text';
import { SelectButtonTheme } from '@/enums/button';
import { Role } from '@/enums/auth';
import { TextVariant } from '@/enums/text';

/** The `TopBar.roles` key naming each role, or null for one the app does not know. */
const roleKey = (role: string): 'admin' | 'viewer' | null => {
	const normalized = role.toLowerCase();
	return normalized === Role.Admin || normalized === Role.Viewer ? normalized : null;
};

export const UserMenu = ({ version }: { version?: string }) => {
	const t = useTranslations('TopBar');
	const localeItem = useLocaleMenuItem();
	const { data } = useSession();
	const router = useRouter();
	const [signingOut, setSigningOut] = useState(false);

	if (!data) return null;

	const { user } = data;
	const initial = (user.name || user.email || '?').charAt(0).toUpperCase();
	const fullName = user.name || user.email;
	const role = user.role == null ? null : roleKey(user.role);
	// A role this build does not know is shown as the server spelled it.
	const roleLabel = user.role == null ? null : role == null ? user.role : t(`roles.${role}`);

	const canManageTokens = userCan(
		{ id: user.id, role: user.role ?? null },
		{ apiToken: ['manage'] },
	);

	const handleSignOut = async () => {
		setSigningOut(true);
		await signOut();
		// Hard navigation so the root layout re-runs server-side without a
		// session and drops the app shell (NavRail / top bar).
		window.location.href = '/login';
	};

	return (
		<PopoverMenu
			header={
				// The fixed width is what gives a long email something to be
				// clipped against, since the menu is otherwise as wide as its
				// widest item.
				<div className="w-56 px-3 py-1 text-xs text-secondary">
					{version ? <p>{t('version', { version })}</p> : null}
					<Text text={fullName} variant={TextVariant.Strong} />
					{roleLabel ? <p className="text-xs">{roleLabel}</p> : null}
				</div>
			}
			items={[
				...(canManageTokens
					? [
							{
								label: t('apiTokens'),
								onClick: () => router.push('/account/api-tokens'),
							},
						]
					: []),
				{
					// The language the click switches to, named in that language.
					label: localeItem.label,
					onClick: localeItem.onSelect,
					disabled: localeItem.disabled,
				},
				{
					label: signingOut ? t('signingOut') : t('signOut'),
					onClick: () => {
						void handleSignOut();
					},
					disabled: signingOut,
				},
			]}
			trigger={({ open, toggle }) => (
				<SelectButton
					theme={SelectButtonTheme.Avatar}
					onClick={toggle}
					aria-haspopup="menu"
					aria-expanded={open}
					aria-label={t('userMenu')}
				>
					{initial}
				</SelectButton>
			)}
		/>
	);
};
