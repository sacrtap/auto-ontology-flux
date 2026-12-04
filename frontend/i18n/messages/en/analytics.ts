// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

const messages = {
	Analytics: {
		title: 'Analytics',
		download: 'Download',
		preparing: 'Preparing download…',
		loading: 'Loading analytics',
		empty: {
			title: 'No Analytics Recorded Yet',
			description:
				'Analytics are captured automatically when you send messages in a conversation.',
		},
		columns: {
			timestamp: 'Timestamp',
			user: 'User',
			source: 'Source',
			question: 'Question',
			reasoning: 'Reasoning',
			sql: 'SQL',
		},
		errors: {
			load: 'Failed to load analytics',
			loadTitle: "Couldn't load analytics",
			download: 'Failed to download analytics',
			downloadTitle: "Couldn't download analytics",
		},
	},
	Chart: {
		aria: '{type} chart: {title}',
		types: {
			bar: 'bar',
			hbar: 'hbar',
			line: 'line',
			area: 'area',
			groupedBar: 'grouped-bar',
			delta: 'delta',
		},
		result: 'Result',
		kpiAcrossAll: 'across all {count}',
		toolbar: {
			hideData: 'Hide data',
			showData: 'Show data',
			csvTitle: 'Download the Chart Data as CSV',
		},
		table: {
			regionAria: 'Chart data',
			queryResults: 'Query results',
		},
		carousel: {
			previous: 'Previous Chart',
			next: 'Next Chart',
		},
		truncation: 'Showing top {shown} of {total}',
	},
};

export default messages;
