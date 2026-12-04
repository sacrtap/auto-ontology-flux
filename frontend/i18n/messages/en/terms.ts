// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

const messages = {
	Terms: {
		title: 'Business Glossary',
		loading: 'Loading terms',
		search: {
			placeholder: 'Search Terms…',
			aria: 'Search terms',
		},
		card: {
			tags: 'Tags',
			none: 'None',
			noDescription: 'No Description Available',
			columnAttributes: 'Column Attributes',
			sqlAttributes: 'SQL Attributes',
			relatedTerms: 'Related Terms',
			zones: 'Zones',
		},
		list: {
			loadFailed: 'Failed to load terms',
			errorTitle: "Couldn't load terms",
			retry: 'Retry',
			noMatch: 'No Terms Match Your Search',
			none: 'No Terms Created Yet',
		},
		sections: {
			description: 'Description',
			sampleValues: 'Sample Values',
			synonyms: 'Synonyms',
			entities: 'Entities',
			zones: 'Zones',
			relatedTerms: 'Related Terms',
			primaryColumn: 'Primary Column',
			referencedColumns: 'Referenced Columns',
			sql: 'SQL',
			tags: 'Tags',
			sampleValuesReadOnlyTyped:
				'Sample values of a column typed {type} are read-only — only text-typed columns (text, varchar, json, …) can be edited.',
			sampleValuesReadOnlyUntyped:
				'Sample values of a column with no declared type are read-only — only text-typed columns (text, varchar, json, …) can be edited.',
		},
		columns: {
			attributeName: 'Attribute Name',
			description: 'Description',
			certification: 'Certification',
		},
		owners: {
			term: 'Term Owner',
		},
		actions: {
			edit: 'Edit',
			delete: 'Delete',
			createSqlAttribute: 'Create New SQL Attribute',
			save: 'Save',
			saving: 'Saving…',
			create: 'Create',
			creating: 'Creating…',
			validateSql: 'Validate SQL',
			validating: 'Validating…',
		},
		aria: {
			edit: 'Edit {name}',
			delete: 'Delete {name}',
		},
		notFound: {
			term: 'Term Not Found',
			sqlAttribute: 'SQL Attribute Not Found',
			columnAttribute: 'Column Attribute Not Found',
		},
		tables: {
			sqlAttributesEmpty: 'SQL Attribute Does Not Exist',
		},
		sqlCode: {
			title: 'SQL Code',
			label: 'SQL Code',
		},
		createSqlAttribute: {
			title: 'Create New SQL Attribute',
			name: 'Attribute Name',
			namePlaceholder: 'Attribute Name',
			description: 'Description (Optional)',
			descriptionPlaceholder: 'Add Description',
		},
		deleteSqlAttribute: {
			title: 'Delete SQL Attribute',
			message: 'Are you sure you want to delete <b>{name}</b>? This action cannot be undone.',
		},
		validation: {
			valid: 'SQL is valid.',
			failed: 'SQL validation failed',
		},
		errors: {
			updateCertification: 'Failed to update certification',
			createSqlAttribute: 'Failed to create SQL attribute',
			deleteSqlAttribute: 'Failed to delete SQL attribute',
			updateSqlAttribute: 'Failed to update SQL attribute',
			updateColumnAttribute: 'Failed to update column attribute',
			updateTerm: 'Failed to update term',
			saveSql: 'Failed to save SQL',
			sqlAttributeNotFound: 'SQL attribute not found',
			sqlAttributeNameBlank: 'SQL attribute name cannot be blank',
			columnAttributeNotFound: 'Column attribute not found',
			columnAttributeNameBlank: 'Column attribute name cannot be blank',
			termNotFound: 'Term not found',
			termNameBlank: 'Term name cannot be blank',
		},
	},
};

export default messages;
