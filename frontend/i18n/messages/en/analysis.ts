// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

const messages = {
	Analysis: {
		pageTitle: 'Analysis',
		title: {
			pql: 'PQL Analyses',
			sql: 'Custom Analyses',
		},
		createNew: 'Create New {mode} Analysis',
		search: {
			placeholder: 'Search {mode} Analyses…',
			aria: 'Search {mode} analyses',
		},
		loadingAria: 'Loading {mode} analyses',
		loadFailed: 'Failed to load {mode} analyses',
		errorTitle: "Couldn't load {mode} analyses",
		retry: 'Retry',
		empty: {
			noMatch: 'No {mode} Analyses Match Your Search',
			none: 'No {mode} Analyses Created Yet',
		},
		menu: {
			edit: 'Edit',
			delete: 'Delete',
			actionsAria: 'Actions for {name}',
		},
		modal: {
			editTitle: 'Edit {mode} Analysis',
			createTitle: 'Create New {mode} Analysis',
			name: 'Name',
			namePlaceholder: '{mode} Analysis Name',
			description: 'Description',
			descriptionPlaceholder: 'Add Short Description',
			save: 'Save',
			saving: 'Saving…',
			validateSql: 'Validate SQL',
			validating: 'Validating…',
			pqlPlaceholder: 'PREDICT ...',
			sqlPlaceholder: 'SELECT ...',
		},
		delete: {
			title: 'Delete {mode} Analysis',
			message: 'Are you sure you want to delete <b>{name}</b>? This action cannot be undone.',
		},
		errors: {
			loadPql: 'Failed to load PQL analyses',
			loadSql: 'Failed to load custom analyses',
			delete: 'Failed to delete {mode} analysis',
			update: 'Failed to update {mode} analysis',
			create: 'Failed to create {mode} analysis',
			validation: 'SQL validation failed',
		},
		validation: {
			valid: 'SQL is valid.',
			failed: 'SQL validation failed',
		},
	},
};

export default messages;
