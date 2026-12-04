// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

const messages = {
	Discovery: {
		title: 'Discovery',
		search: {
			placeholder: 'Search…',
			aria: 'Search Auto Ontology',
		},
		actions: {
			apply: 'Apply',
			reset: 'Reset',
			tryAgain: 'Try Again',
		},
		filters: {
			panelAria: 'Discovery filters',
			expandAria: 'Expand filters',
			collapseAria: 'Collapse filters',
			title: 'Filters',
			resetAll: 'Reset All ({count})',
			objects: 'Objects',
			tags: 'Tags',
			data: 'Data',
			searchInDescription: 'Search In Description',
			objectsAria: 'Filter by object type',
			tagsAria: 'Filter by tag',
			dataAria: 'Filter by database or schema',
			descriptionAria: 'Search in description',
			filterBy: 'Filter By',
			selectAll: 'Select All',
			deselectAll: 'Deselect All',
			all: 'All',
			none: 'None',
			selected: 'Selected ({count})',
			filtered: 'Filtered',
			blanks: '(Blanks)',
			searchTagsPlaceholder: 'Search tags…',
			searchTagsAria: 'Search tags',
			loadingTags: 'Loading tags…',
			noTags: 'No tags exist yet',
			noTagMatch: 'No tag matches this search',
			couldNotLoadTags: 'Could not load tags',
			loadingDatabases: 'Loading databases…',
			noDatabases: 'No databases are connected',
			couldNotLoadDatabases: 'Could not load databases',
		},
		results: {
			errorTitle: 'Search Is Unavailable',
			noMatchesTitle: 'No Results Match Your Search',
			startTitle: 'Search Auto Ontology',
			noMatchesDescription: "Don't give up, search harder!",
			startDescription:
				'Find terms, attributes, analyses and catalog objects by name, description or synonym.',
			requestFailed: 'Request failed',
		},
		rules: {
			untaggedHint: 'A search for untagged objects cannot be saved as a rule',
			untaggableHint: 'These results cannot carry tags, so a rule cannot be saved from them',
			runFirst: 'Run a search before saving a rule.',
			untagged: 'A search for untagged objects cannot be saved as a rule.',
			saveFailed: 'Failed to save the rule.',
		},
		objectTypeTabs: {
			term: 'Terms',
			columnAttribute: 'Column Attributes',
			sqlAttribute: 'SQL Attributes',
			analysis: 'Analyses',
			pqlAnalysis: 'PQL Analyses',
			database: 'Databases',
			schema: 'Schemas',
			table: 'Tables',
			view: 'Views',
			column: 'Columns',
			tag: 'Tags',
		},
		countsUnavailable: 'Result counts are unavailable.',
		limitBanner: 'Viewing the top {limit} results. Try filtering for more accurate results.',
	},
};

export default messages;
