// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

const messages = {
	Data: {
		title: 'Data',
		nodeKinds: {
			database: 'database',
			schema: 'schema',
			baseTable: 'base table',
			view: 'view',
			materializedView: 'materialized view',
			column: 'column',
		},
		treeAria: 'Datasource tree',
		loadFailed: 'Failed to load databases',
		errorTitle: "Couldn't load databases",
		loadingAria: 'Loading databases',
		loadingWorkspaceAria: 'Loading data workspace',
		noDatabases: 'No Databases Found',
		panelAria: 'Datasource tree',
		expandAria: 'Expand explorer',
		collapseAria: 'Collapse explorer',
		noFocusedNode: 'No catalog node is selected',
		saveFailed: 'Failed to save changes',
		certificationFailed: 'Failed to update certification',
		focus: {
			loading: 'Loading…',
			loadingDetails: 'Loading catalog details…',
			catalog: 'Catalog',
			noDatabases: 'No databases are available yet.',
			chooseDatabase: 'Choose a database in the tree or pick one from the table below.',
			allData: 'All Data',
			description: 'Description',
			information: 'Information',
			database: 'Database',
			schema: 'Schema',
			table: 'Table',
			column: 'Column',
			schemas: 'Schemas',
			tables: 'Tables',
			columns: 'Columns',
			name: 'Name',
			type: 'Type',
			dataType: 'Data Type',
			position: 'Position',
			certification: 'Certification',
			sampleValues: 'Sample Values',
			tags: 'Tags',
			tableOwner: 'Table Owner',
			databasesCount: 'Databases ({count})',
			schemasCount: 'Schemas ({count})',
			tablesCount: 'Tables ({count})',
			columnsCount: 'Columns ({count})',
			sampleValuesReadOnlyTyped:
				'Sample values of a column typed {type} are read-only — only text-typed columns (text, varchar, json, …) can be edited.',
			sampleValuesReadOnlyUntyped:
				'Sample values of a column with no declared type are read-only — only text-typed columns (text, varchar, json, …) can be edited.',
		},
	},
};

export default messages;
