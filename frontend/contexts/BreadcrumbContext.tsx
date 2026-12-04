// SPDX-FileCopyrightText: Copyright (c) 2024-2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

'use client';

import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useState,
	type ReactNode,
} from 'react';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { BreadcrumbItem, CrumbIconName } from '@/common/Breadcrumbs';

/** The `Nav.breadcrumb` key naming each destination's section. */
type SectionKey =
	| 'chat'
	| 'discovery'
	| 'glossary'
	| 'analysis'
	| 'exploration'
	| 'data'
	| 'analytics'
	| 'settings';

/** The `Nav.settingsSections` key naming each Settings sub-page. */
type SettingsSectionKey =
	| 'connections'
	| 'zones'
	| 'tags'
	| 'rules'
	| 'semanticInput'
	| 'semanticCompilation'
	| 'pii'
	| 'agentSettings'
	| 'users'
	| 'sso'
	| 'importExport';

/** A section's key in the catalog, and its icon from the design library. */
type Section = { labelKey: SectionKey; icon: CrumbIconName };

// Each page's name and icon, from the design library, on its crumb.
const SECTIONS: Record<string, Section> = {
	'/chat': { labelKey: 'chat', icon: 'chat' },
	'/discovery': { labelKey: 'discovery', icon: 'discovery' },
	'/terms': { labelKey: 'glossary', icon: 'glossary' },
	'/analysis': { labelKey: 'analysis', icon: 'analysis' },
	'/exploration': { labelKey: 'exploration', icon: 'exploration' },
	'/data': { labelKey: 'data', icon: 'data' },
	'/analytics': { labelKey: 'analytics', icon: 'analytics' },
	'/settings': { labelKey: 'settings', icon: 'settings' },
};

const SETTINGS_SECTION_KEYS: Record<string, SettingsSectionKey> = {
	connections: 'connections',
	zones: 'zones',
	tags: 'tags',
	rules: 'rules',
	'semantic-input': 'semanticInput',
	'semantic-compilation': 'semanticCompilation',
	pii: 'pii',
	'agent-settings': 'agentSettings',
	users: 'users',
	sso: 'sso',
	'import-export': 'importExport',
};

const EMPTY_TRAIL: BreadcrumbItem[] = [];

/** The catalog whose crumb the path sits under, before its label is resolved. */
type SectionAtPath = { href: string; labelKey: SectionKey; icon: CrumbIconName };

const sectionForPath = (path: string): SectionAtPath | null => {
	const href = Object.keys(SECTIONS).find(
		(prefix) => path === prefix || path.startsWith(`${prefix}/`),
	);
	const section = href == null ? undefined : SECTIONS[href];
	return href != null && section != null
		? { href, labelKey: section.labelKey, icon: section.icon }
		: null;
};

/**
 * What the path's crumbs name, kept as keys rather than as copy: the trail has
 * to read in the active language, and a language change renames it without a
 * navigation.
 */
type RouteCrumbs = {
	section: SectionAtPath;
	/** The Settings sub-page, when the path is one. */
	subSection?: { labelKey: SettingsSectionKey; slug: string };
};

const crumbsForPath = (path: string): RouteCrumbs | null => {
	const section = sectionForPath(path);
	if (section == null) return null;
	if (section.href !== '/settings') return { section };

	const slug = path.split('/')[2];
	const labelKey = slug == null ? undefined : SETTINGS_SECTION_KEYS[slug];
	return labelKey == null
		? { section }
		: { section, subSection: { labelKey, slug: slug as string } };
};

const trailKey = (items: BreadcrumbItem[]): string =>
	items.map((item) => `${item.label}\u0000${item.href ?? ''}`).join('\u0001');

type BreadcrumbContextValue = {
	items: BreadcrumbItem[];
	setTrail: (items: BreadcrumbItem[]) => void;
	rightSlot: ReactNode;
	setRightSlot: (node: ReactNode) => void;
};

const BreadcrumbContext = createContext<BreadcrumbContextValue>({
	items: EMPTY_TRAIL,
	setTrail: () => {},
	rightSlot: null,
	setRightSlot: () => {},
});

export const BreadcrumbProvider = ({ children }: { children: ReactNode }) => {
	const t = useTranslations('Nav.breadcrumb');
	const tSettings = useTranslations('Nav.settingsSections');
	const pathname = usePathname();
	const [prevPath, setPrevPath] = useState<string | null>(null);
	const [routeTrail, setRouteTrail] = useState<RouteCrumbs | null>(null);
	const [trail, setTrailRaw] = useState<BreadcrumbItem[]>(EMPTY_TRAIL);
	const [rightSlot, setRightSlotRaw] = useState<ReactNode>(null);

	const setRightSlot = useCallback((node: ReactNode) => setRightSlotRaw(node), []);

	const setTrail = useCallback((next: BreadcrumbItem[]) => {
		setTrailRaw((prev) => (trailKey(prev) === trailKey(next) ? prev : next));
	}, []);

	// The trail names the page you are on, and whatever you have zoomed into on
	// it (a database, a term). Where you came from is not part of it.
	if (pathname !== prevPath) {
		setRouteTrail(crumbsForPath(pathname));
		setTrailRaw(EMPTY_TRAIL);
		setPrevPath(pathname);
	}

	// The route's own crumbs are named while rendering, so the active language
	// reaches them as soon as the provider's messages change.
	const routeCrumbs = useMemo((): BreadcrumbItem[] => {
		if (routeTrail == null) return EMPTY_TRAIL;
		const { section, subSection } = routeTrail;
		const sectionCrumb: BreadcrumbItem = {
			label: t(section.labelKey),
			href: section.href,
			icon: section.icon,
		};
		if (subSection == null) return [sectionCrumb];
		return [
			sectionCrumb,
			{ label: tSettings(subSection.labelKey), href: `/settings/${subSection.slug}` },
		];
	}, [routeTrail, t, tSettings]);

	const items = useMemo(
		() => (trail.length === 0 ? routeCrumbs : [...routeCrumbs, ...trail]),
		[routeCrumbs, trail],
	);

	const value = useMemo(
		() => ({ items, setTrail, rightSlot, setRightSlot }),
		[items, setTrail, rightSlot, setRightSlot],
	);

	return <BreadcrumbContext.Provider value={value}>{children}</BreadcrumbContext.Provider>;
};

export const useBreadcrumbs = () => useContext(BreadcrumbContext);

export const useBreadcrumbTrail = (items: BreadcrumbItem[]) => {
	const { setTrail } = useBreadcrumbs();

	useEffect(() => {
		setTrail(items);
	});

	useEffect(() => () => setTrail(EMPTY_TRAIL), [setTrail]);
};
