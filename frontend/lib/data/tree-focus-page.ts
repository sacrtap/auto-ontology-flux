// SPDX-FileCopyrightText: Copyright (c) 2024-2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { entitySidePanel } from '@/common/SidePanel';
import type { SinglePageFormat } from '@/common/SinglePageView';
import { IconName } from '@/common/icons';
import { catalogNodeInfo } from '@/components/dataPage/catalog-node-utils';
import { getTableType } from '@/components/dataPage/get-table-type';
import {
	ComposerColumnType,
	ComposerSectionKind,
	DataModels,
	TableType,
	TreeFocusState,
} from '@/enums/datasources';
import type { Column, Database, Schema, Table } from '@/types/datasources';
import type { ComposerCertification, ComposerSection } from '@/types/composer-section';
import type { TagChip } from '@/types/tags';
import { isCatalogBranchLoadedForFocus } from '@/lib/data/catalog-branch-loaded';
import { fieldStatus } from '@/lib/certification';
import { entityOwnerSection } from '@/lib/owners';
import { entityTagsSection } from '@/lib/tags';
import { OwnerPermission, type Owner } from '@/types/owners';
import { sampleValuesEditable } from '@/lib/column-types';

export type TreeResolved =
	| { type: TreeFocusState.NONE }
	| { type: TreeFocusState.LOADING }
	| { type: DataModels.DB; database: Database }
	| { type: DataModels.SCHEMA; database: Database; schema: Schema }
	| { type: DataModels.TABLE; database: Database; schema: Schema; table: Table }
	| {
			type: DataModels.COLUMN;
			database: Database;
			schema: Schema;
			table: Table;
			column: Column;
	  };

/**
 * The copy a tree-focus page is built from, resolved in the caller's language.
 *
 * The builder below runs outside React (it is called from an async page
 * loader), so it cannot call a translation hook itself. Passing the already
 * resolved strings keeps every label in the message catalog while the builder
 * stays a plain function over data. The `*Count` members take the number
 * because their messages interpolate it — `"Schemas ({count})"` — rather than
 * concatenating a count onto a translated fragment.
 */
export type TreeFocusCopy = {
	loading: string;
	loadingDetails: string;
	catalog: string;
	noDatabases: string;
	chooseDatabase: string;
	allData: string;
	description: string;
	information: string;
	database: string;
	schema: string;
	table: string;
	column: string;
	schemas: string;
	tables: string;
	columns: string;
	name: string;
	type: string;
	dataType: string;
	position: string;
	certification: string;
	sampleValues: string;
	tags: string;
	tableOwner: string;
	databasesCount: (count: number) => string;
	schemasCount: (count: number) => string;
	tablesCount: (count: number) => string;
	columnsCount: (count: number) => string;
	sampleValuesReadOnlyTyped: (type: string) => string;
	sampleValuesReadOnlyUntyped: string;
	/** A node kind's name in the caller's language (see `catalogNodeLabel`). */
	nodeKinds: (kind: DataModels | TableType) => string;
};

function splitFocusSegments(focusId: string): string[] {
	return focusId.split('|').filter((segment) => segment.length > 0);
}

function resolvePendingColumnFocus(focusId: string, databases: Database[]): TreeResolved {
	const segments = splitFocusSegments(focusId);
	if (segments.length !== 4) return { type: TreeFocusState.NONE };
	const databaseId = segments[0];
	if (!databaseId || !databases.some((database) => database.id === databaseId))
		return { type: TreeFocusState.NONE };
	if (isCatalogBranchLoadedForFocus(databases, focusId)) return { type: TreeFocusState.NONE };
	return { type: TreeFocusState.LOADING };
}

export function resolveTreeNode(focusId: string | null, databases: Database[]): TreeResolved {
	if (!focusId) return { type: TreeFocusState.NONE };
	const segments = splitFocusSegments(focusId);
	if (segments.length === 0) return { type: TreeFocusState.NONE };

	for (const database of databases) {
		if (segments[0] !== database.id) continue;
		if (segments.length === 1) return { type: DataModels.DB, database };

		for (const schema of database.schemas) {
			if (segments[1] !== schema.id) continue;
			if (segments.length === 2) return { type: DataModels.SCHEMA, database, schema };

			for (const table of schema.tables) {
				if (segments[2] !== table.id) continue;
				if (segments.length === 3)
					return { type: DataModels.TABLE, database, schema, table };

				for (const column of table.columns) {
					if (segments.length === 4 && segments[3] === column.id) {
						return { type: DataModels.COLUMN, database, schema, table, column };
					}
				}
			}
		}
	}

	if (segments.length === 4 && databases.some((database) => database.id === segments[0])) {
		return resolvePendingColumnFocus(focusId, databases);
	}

	return { type: TreeFocusState.NONE };
}

function baseCardsForEntity(
	copy: TreeFocusCopy,
	description: string,
	items: { label: string; value: string }[],
	certification?: ComposerCertification,
): ComposerSection[] {
	return [
		{
			type: ComposerSectionKind.TEXT_CARD,
			id: 'description',
			title: copy.description,
			body: description,
			editable: true,
			certification,
		},
		{
			type: ComposerSectionKind.INFO_GRID,
			id: 'information',
			title: copy.information,
			items,
		},
	];
}

/**
 * The page for whichever catalog node *focusId* names, built from the tree the
 * caller already holds.
 *
 * *tagOptions* is every tag that exists, which the picker on a table's or a
 * column's page offers; the other kinds carry no tags, so an empty list is the
 * right answer for a caller that knows the focus is one of those. *copy* is
 * that caller's language: every heading, column label and empty state below
 * comes from it, and the catalog data itself (names, ids, types) passes
 * through untouched.
 */
export function buildTreeFocusPageFormat(
	focusId: string | null,
	databases: Database[],
	tagOptions: TagChip[],
	owners: Owner[],
	copy: TreeFocusCopy,
): SinglePageFormat {
	const resolvedFocus = resolveTreeNode(focusId, databases);

	if (resolvedFocus.type === TreeFocusState.LOADING) {
		const sections: ComposerSection[] = [
			{
				type: ComposerSectionKind.LOADING_PANEL,
				id: 'tree-focus-loading',
				message: copy.loadingDetails,
			},
		];
		return {
			sections,
			header: { header: { title: copy.loading } },
		};
	}

	if (resolvedFocus.type === TreeFocusState.NONE) {
		const sections: ComposerSection[] = [
			{
				type: ComposerSectionKind.TEXT_CARD,
				id: 'catalog-intro',
				title: copy.catalog,
				body: databases.length === 0 ? copy.noDatabases : copy.chooseDatabase,
			},
		];
		if (databases.length > 0) {
			sections.push({
				type: ComposerSectionKind.DATA_TABLE,
				id: 'all-databases',
				title: copy.databasesCount(databases.length),
				rowIdKey: 'id',
				columns: [
					{ key: 'name', label: copy.name },
					{ key: 'schemas', label: copy.schemas },
				],
				rows: databases.map((database) => ({
					id: database.id,
					name: database.name,
					schemas: String(database.num_of_schemas),
				})),
			});
		}
		return {
			sections,
			header: { header: { title: copy.allData, icon: IconName.Database } },
		};
	}

	const sections: ComposerSection[] = [];

	switch (resolvedFocus.type) {
		case DataModels.DB: {
			const { database } = resolvedFocus;
			sections.push(
				...baseCardsForEntity(copy, database.description ?? '', [
					{ label: copy.schemas, value: String(database.schemas.length) },
				]),
			);
			sections.push({
				type: ComposerSectionKind.DATA_TABLE,
				id: 'child-schemas',
				title: copy.schemasCount(database.schemas.length),
				rowIdKey: 'id',
				columns: [
					{ key: 'name', label: copy.name },
					{ key: 'tables', label: copy.tables },
				],
				rows: database.schemas.map((schema) => ({
					id: schema.id,
					name: schema.schema_name,
					tables: String(schema.tables_count),
				})),
			});
			return {
				sections,
				header: {
					header: {
						title: database.name,
						icon: catalogNodeInfo[DataModels.DB].icon,
						entityId: database.id,
					},
				},
			};
		}
		case DataModels.SCHEMA: {
			const { database, schema } = resolvedFocus;
			sections.push(
				...baseCardsForEntity(copy, schema.description ?? '', [
					{ label: copy.schema, value: schema.schema_name },
					{ label: copy.database, value: database.name },
					{ label: copy.tables, value: String(schema.tables_count) },
				]),
			);
			sections.push({
				type: ComposerSectionKind.DATA_TABLE,
				id: 'child-tables',
				title: copy.tablesCount(schema.tables.length),
				rowIdKey: 'id',
				columns: [
					{ key: 'name', label: copy.name },
					{ key: 'columns', label: copy.columns },
					{
						key: 'certification',
						label: copy.certification,
						type: ComposerColumnType.CERTIFICATION,
						align: 'center',
					},
				],
				rows: schema.tables.map((table) => ({
					id: table.id,
					name: table.name,
					columns: String(table.columns_count),
					certification: fieldStatus(table.description_certified === true),
					owner_id: table.owner_id ?? '',
				})),
			});
			return {
				sections,
				header: {
					header: {
						title: schema.schema_name,
						icon: catalogNodeInfo[DataModels.SCHEMA].icon,
						entityId: schema.id,
					},
				},
			};
		}
		case DataModels.TABLE: {
			const { table } = resolvedFocus;
			const tableInfo = catalogNodeInfo[getTableType(table.table_type)];
			sections.push(
				...baseCardsForEntity(
					copy,
					table.description ?? '',
					[
						{ label: copy.type, value: copy.nodeKinds(getTableType(table.table_type)) },
						{ label: copy.name, value: table.name },
						{ label: copy.schema, value: table.schema_name },
						{ label: copy.database, value: table.database_name },
						{ label: copy.columns, value: String(table.columns_count) },
					],
					{ certified: table.description_certified === true },
				),
			);
			sections.push({
				type: ComposerSectionKind.DATA_TABLE,
				id: 'child-columns',
				title: copy.columnsCount(table.columns.length),
				rowIdKey: 'id',
				columns: [
					{ key: 'ordinal_position', label: '#' },
					{ key: 'name', label: copy.name },
					{ key: 'data_type', label: copy.type },
					{
						key: 'certification',
						label: copy.certification,
						type: ComposerColumnType.CERTIFICATION,
						align: 'center',
					},
				],
				rows: table.columns.map((column) => ({
					id: column.id,
					ordinal_position: String(column.ordinal_position),
					name: column.column_name,
					data_type: column.data_type?.trim() ? column.data_type : '—',
					certification: fieldStatus(column.description_certified === true),
				})),
			});
			return {
				sections,
				header: {
					header: {
						title: table.name,
						icon: tableInfo.icon,
						entityId: table.id,
					},
				},
				rightPanel: entitySidePanel({
					owner: entityOwnerSection(
						table.owner_id,
						owners,
						OwnerPermission.catalog,
						true,
						copy.tableOwner,
					),
					tags: { ...entityTagsSection(table.tags, tagOptions), title: copy.tags },
				}),
			};
		}
		case DataModels.COLUMN: {
			const { column, table } = resolvedFocus;
			const samplesEditable = sampleValuesEditable(column.data_type);
			sections.push(
				{
					type: ComposerSectionKind.TEXT_CARD,
					id: 'description',
					title: copy.description,
					body: column.description ?? '',
					editable: true,
					certification: { certified: column.description_certified === true },
				},
				{
					type: ComposerSectionKind.TAG_LIST,
					id: 'sample_values',
					title: copy.sampleValues,
					values: Array.isArray(column.sample_values) ? column.sample_values : [],
					editable: samplesEditable,
					hint: samplesEditable
						? undefined
						: column.data_type?.trim()
							? copy.sampleValuesReadOnlyTyped(column.data_type.trim())
							: copy.sampleValuesReadOnlyUntyped,
				},
				{
					type: ComposerSectionKind.INFO_GRID,
					id: 'information',
					title: copy.information,
					items: [
						{ label: copy.column, value: column.column_name },
						{
							label: copy.dataType,
							value: column.data_type?.trim() ? column.data_type : '—',
						},
						{ label: copy.table, value: column.table_name },
						{ label: copy.position, value: String(column.ordinal_position) },
					],
				},
			);
			return {
				sections,
				header: {
					header: {
						title: column.column_name,
						icon: catalogNodeInfo[DataModels.COLUMN].icon,
						entityId: column.id,
					},
				},
				rightPanel: entitySidePanel({
					owner: entityOwnerSection(
						table.owner_id,
						owners,
						OwnerPermission.catalog,
						false,
						copy.tableOwner,
					),
					tags: { ...entityTagsSection(column.tags, tagOptions), title: copy.tags },
				}),
			};
		}
	}
}
