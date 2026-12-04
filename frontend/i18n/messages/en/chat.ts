// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

const messages = {
	Chat: {
		sidebar: {
			newChat: 'New Chat',
			toggleSidebar: 'Toggle sidebar',
			conversationOptions: 'Conversation options',
			loadingConversations: 'Loading conversations',
			noConversations: 'No Conversations Yet',
			rename: 'Rename',
			delete: 'Delete',
			deleteTitle: 'Delete Conversation',
			deleteMessage:
				'Are you sure you want to delete this conversation? This action cannot be undone.',
			untitled: 'New conversation',
		},
		input: {
			placeholder: 'Ask a Question…',
			send: 'Send message',
			stop: 'Stop generation',
		},
		messageList: {
			loading: 'Loading messages',
			emptyTitle: 'Ask a Question',
			emptyDescription:
				'Type a natural-language question and the system will search your data, construct a SQL query, and return results.',
		},
		thinking: {
			agentName: 'Auto Ontology Agent',
		},
		message: {
			queryResults: 'Query results',
			downloadCsv: 'Download the Query Results as CSV',
			raw: 'Raw',
			emptyValue: 'null',
		},
		semanticNotReady: {
			title: 'Semantic Layer Not Ready',
			description: "The semantic layer hasn't been created yet, so I can't answer questions.",
		},
		table: {
			empty: 'No Data Available',
		},
		view: {
			checkingSemanticLayer: 'Checking semantic layer',
			buildingCharts: 'Building charts',
		},
		answer: {
			genericError:
				'Something went wrong. Please try again, and if the issue persists, contact our support',
		},
		transport: {
			serverResponded: 'Server responded with {status}',
			connectionClosed: 'Connection closed before the agent finished.',
			unknownError: 'Unknown error',
		},
		metadata: {
			title: 'Chat',
		},
	},
};

export default messages;
