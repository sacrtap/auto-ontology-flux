// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Messages for `app/api/**` route handlers, except the Better Auth catch-all.
// Keys are semantic and shared: identical English strings use one key.
const messages = {
	ApiErrors: {
		// Shared request-shape validation.
		jsonBodyRequired: 'A JSON body is required.',
		bodyMustBeJson: 'Body must be JSON.',
		enabledMustBeBoolean: '`enabled` must be a boolean.',
		forbidden: 'Forbidden',

		// Conversations.
		conversationNotFound: 'Conversation not found',

		// API tokens.
		tokenNameRequired: 'A token name is required.',
		tokenNameTooLong: 'A token name may be at most {max} characters.',
		expiresInDaysMustBeNumber: 'expires_in_days must be a number.',
		expiresInDaysOutOfRange: 'expires_in_days must be between {min} and {max}.',
		sessionRequiredForTokenManagement:
			'API tokens must be managed from a signed-in session, not with an API token.',

		// Configuration toggles.
		timeoutMustBeWholeSecondsRange:
			'Timeout must be a whole number of seconds from {min} to {max}.',

		// Custom prompts.
		customPromptNotFound: 'Custom prompt not found',

		// Invitations and password resets.
		invitationInvalidOrExpired: 'This invitation is invalid or has expired.',
		invitationNotFound: 'Invitation not found.',
		passwordRequired: 'A password is required.',
		userIdRequired: 'A user id is required.',
		validEmailRequired: 'A valid email is required.',
		roleMustBeAdminOrViewer: 'Role must be admin or viewer.',
		passwordTooShort: 'Password must be at least {min} characters.',
		passwordTooLong: 'Password must be at most {max} characters.',
		inviteEmailConflict: 'A user with this email already exists.',
		cannotResetOwnPassword: 'You cannot reset your own password this way.',
		userNotFound: 'User not found.',

		// SSO discovery.
		missingIssuerParameter: 'Missing "issuer" query parameter.',
		invalidIssuerUrl: 'Invalid issuer URL.',
		issuerMustUseHttps: 'Issuer must use https.',
		discoveryRequestFailed: 'Discovery request failed (HTTP {status}).',
		discoveryRequestTimedOut: 'Discovery request timed out.',
		discoveryEndpointUnreachable: 'Could not reach the discovery endpoint.',
		discoveryDocumentMissing: 'Discovery document is missing "{key}".',

		// Chat proxy.
		missingConversationId: 'Missing conversation_id',
		backendConnectionFailed: 'Backend connection failed',
		upstreamRespondedWith: 'Upstream responded with {status}',
		upstreamCancelRequestFailed: 'Upstream cancel request failed',
		upstreamWatchRequestFailed: 'Upstream watch request failed',
	},
};

export default messages;
