// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

const messages = {
	Account: {
		meta: {
			title: 'Account',
		},
		apiTokens: {
			metaTitle: 'API Tokens',
			title: 'API Tokens',
			description:
				'Call the Auto Ontology API from scripts without signing in. A token acts as you — it can do exactly what your account can, and nothing more.',
			newToken: 'New Token',
			copyTitle: 'Copy your token now',
			copyDescription:
				'Auto Ontology stores only a hash of it, so this is the one and only time it can be shown. Send it as the <code>x-api-key</code> header.',
			done: 'Done',
			loading: 'Loading…',
			emptyTitle: 'No API Tokens Yet',
			emptyDescription:
				'Create one to authenticate scripts and scheduled jobs against the Auto Ontology API.',
			columns: {
				name: 'Name',
				token: 'Token',
				created: 'Created',
				lastUsed: 'Last Used',
				expires: 'Expires',
				actions: 'Actions',
			},
			unnamed: 'Unnamed',
			never: 'Never',
			revokeAria: 'Revoke {name}',
			revokeFallback: 'token',
			createTitle: 'New API token',
			name: 'Name',
			namePlaceholder: 'nightly-report script',
			expires: 'Expires',
			expiry: {
				never: 'Never',
				days30: '30 days',
				days90: '90 days',
				year1: '1 year',
			},
			createError: 'Give the token a name so you can recognise it later.',
			loadFailed: 'Failed to load API tokens.',
			createFailed: 'Failed to create the token.',
			revokeFailed: 'Failed to revoke the token.',
			cancel: 'Cancel',
			create: 'Create token',
			creating: 'Creating…',
			revokeTitle: 'Revoke Token',
			revokeMessage:
				'Any script using <strong>{name}</strong> will stop working immediately. This cannot be undone.',
			revokeFallbackName: 'this token',
			revoke: 'Revoke',
			actionsLabel: 'Actions',
		},
	},
};

export default messages;
