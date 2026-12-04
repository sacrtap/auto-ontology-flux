// SPDX-FileCopyrightText: Copyright (c) 2024-2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { IconName } from '@/common/icons';
import { DataModels, TableType } from '@/enums/datasources';

/**
 * The catalog node kind names, as message keys under `Data.nodeKinds`.
 *
 * Kept as keys rather than copy: the same node kind is drawn in the tree, in
 * hover cards and in detail pages, and every one of them has to read in the
 * active language. ``DataModels.TABLE`` and ``TableType.BASE_TABLE`` share the
 * ``baseTable`` key, exactly as they shared one title before.
 */
export type CatalogNodeKindKey =
	| 'database'
	| 'schema'
	| 'baseTable'
	| 'view'
	| 'materializedView'
	| 'column';

/** Shared UI metadata for catalog nodes: the icon to draw and the label key to resolve. */
export const catalogNodeInfo: Record<
	DataModels | TableType,
	{ icon: IconName; labelKey: CatalogNodeKindKey }
> = {
	[DataModels.DB]: { icon: IconName.Database, labelKey: 'database' },
	[DataModels.SCHEMA]: { icon: IconName.Schema, labelKey: 'schema' },
	[DataModels.TABLE]: { icon: IconName.Table, labelKey: 'baseTable' },
	[DataModels.VIEW]: { icon: IconName.View, labelKey: 'view' },
	[DataModels.MATERIALIZED_VIEW]: {
		icon: IconName.MaterializedView,
		labelKey: 'materializedView',
	},
	[DataModels.COLUMN]: { icon: IconName.Column, labelKey: 'column' },
};

/** The message key naming this node kind, for a caller that resolves it later. */
export const catalogNodeLabelKey = (kind: DataModels | TableType): CatalogNodeKindKey =>
	catalogNodeInfo[kind].labelKey;

/**
 * The node kind's name in the active language, given that language's
 * `Data.nodeKinds` translator.
 */
export const catalogNodeLabel = (
	t: (key: CatalogNodeKindKey) => string,
	kind: DataModels | TableType,
): string => t(catalogNodeLabelKey(kind));
