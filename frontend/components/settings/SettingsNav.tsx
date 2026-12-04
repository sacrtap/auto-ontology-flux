// SPDX-FileCopyrightText: Copyright (c) 2024-2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';

type NavLabelKey =
	| 'connections'
	| 'zones'
	| 'tags'
	| 'rules'
	| 'pii'
	| 'semanticInput'
	| 'users'
	| 'sso'
	| 'semanticCompilation'
	| 'agentSettings'
	| 'mcpIntegration'
	| 'models'
	| 'importExport';

type NavItem = { labelKey: NavLabelKey; href: string };

/** Internal hrefs only: these are route names, never rendered as text. */
const CONNECTIONS_NAV_ITEM: NavItem = { labelKey: 'connections', href: '/settings/connections' };
const ZONES_NAV_ITEM: NavItem = { labelKey: 'zones', href: '/settings/zones' };
const TAGS_NAV_ITEM: NavItem = { labelKey: 'tags', href: '/settings/tags' };
const RULES_NAV_ITEM: NavItem = { labelKey: 'rules', href: '/settings/rules' };
const PII_SETTINGS_NAV_ITEM: NavItem = {
	labelKey: 'pii',
	href: '/settings/pii',
};
const SEMANTIC_INPUT_NAV_ITEM: NavItem = {
	labelKey: 'semanticInput',
	href: '/settings/semantic-input',
};
const USERS_NAV_ITEM: NavItem = { labelKey: 'users', href: '/settings/users' };
const SSO_NAV_ITEM: NavItem = { labelKey: 'sso', href: '/settings/sso' };
const SEMANTIC_COMPILATION_NAV_ITEM: NavItem = {
	labelKey: 'semanticCompilation',
	href: '/settings/semantic-compilation',
};
const AGENT_SETTINGS_NAV_ITEM: NavItem = {
	labelKey: 'agentSettings',
	href: '/settings/agent-settings',
};
const MCP_INTEGRATION_NAV_ITEM: NavItem = {
	labelKey: 'mcpIntegration',
	href: '/settings/mcp',
};
const MODEL_SETTINGS_NAV_ITEM: NavItem = {
	labelKey: 'models',
	href: '/settings/models',
};
const IMPORT_EXPORT_NAV_ITEM: NavItem = {
	labelKey: 'importExport',
	href: '/settings/import-export',
};

function rowClassName(selected: boolean) {
	return `flex min-h-9 items-center rounded-lg px-3 text-sm no-underline transition-colors ${
		selected
			? 'bg-action-light-hover font-semibold text-heading shadow-sm ring-1 ring-action/30'
			: 'text-heading hover:bg-zinc-100/90 dark:hover:bg-zinc-800/70'
	}`;
}

export type SettingsNavProps = {
	/**
	 * Connections come from the CONNECTION_STRINGS env var, so they are fixed by
	 * config and the section is dropped. Resolved by the server layout rather
	 * than fetched here: a client-side lookup rendered the link for as long as
	 * the request took, then took it away again.
	 */
	connectionsEnvManaged: boolean;
};

// The whole Settings section is admin-only (gated in app/settings/layout.tsx),
// so no per-item role checks are needed here.
export const SettingsNav = ({ connectionsEnvManaged }: SettingsNavProps) => {
	const pathname = usePathname();
	const t = useTranslations('Settings.nav');

	const items: NavItem[] = [];
	if (!connectionsEnvManaged) items.push(CONNECTIONS_NAV_ITEM);
	items.push(
		ZONES_NAV_ITEM,
		TAGS_NAV_ITEM,
		RULES_NAV_ITEM,
		PII_SETTINGS_NAV_ITEM,
		SEMANTIC_INPUT_NAV_ITEM,
		USERS_NAV_ITEM,
		SSO_NAV_ITEM,
		SEMANTIC_COMPILATION_NAV_ITEM,
		AGENT_SETTINGS_NAV_ITEM,
		MCP_INTEGRATION_NAV_ITEM,
		MODEL_SETTINGS_NAV_ITEM,
		IMPORT_EXPORT_NAV_ITEM,
	);

	return (
		<nav
			className="flex min-h-0 flex-1 flex-col gap-y-1 overflow-y-auto px-3 py-2 sm:px-4"
			aria-label={t('ariaLabel')}
		>
			{items.map((item) => {
				const selected = pathname === item.href || pathname.startsWith(`${item.href}/`);
				return (
					<Link key={item.href} href={item.href} className={rowClassName(selected)}>
						{t(item.labelKey)}
					</Link>
				);
			})}
		</nav>
	);
};
