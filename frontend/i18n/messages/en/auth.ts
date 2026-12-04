// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

const messages = {
	Auth: {
		login: {
			loading: 'Loading sign-in options',
			email: 'Email',
			password: 'Password',
			signIn: 'Sign in',
			signingIn: 'Signing in…',
			signInWithSso: 'Sign In with SSO',
			signInWithPassword: 'Sign In with Password',
			backToSso: 'Back to SSO',
			invalidCredentials: 'Invalid email or password.',
			emailNotVerified: 'Please verify your email address before signing in.',
			tooManyAttempts: 'Too many sign-in attempts. Please try again later.',
		},
		invite: {
			invalid: 'This invitation is invalid or has expired.',
			email: 'Email',
			password: 'Password',
			confirmPassword: 'Confirm password',
			passwordsDoNotMatch: 'Passwords do not match.',
			passwordTooShort: 'Password must be at least {min} characters.',
			passwordTooLong: 'Password must be at most {max} characters.',
			couldNotAccept: 'Could not accept the invitation.',
			resetIntro: 'Set a new password for <b>{email}</b>.',
			createIntro: 'Set a password for <b>{email}</b> to finish joining.',
			savePassword: 'Save password',
			createPassword: 'Create password',
			saving: 'Saving…',
			passwordUpdated: 'Password updated. Sign in to continue.',
			accountCreated: 'Account created. Sign in to continue.',
			signIn: 'Sign in',
		},
		oauth: {
			thankYou: 'Thank You',
			success: 'Authentication successful. You can close this page.',
			cancelledTitle: 'Authorization Cancelled',
			cancelledBody:
				'You can close this page and return to the application that started sign-in.',
			consentTitle: 'Authorize MCP access',
			consentBody: '{clientId} is requesting access to Auto Ontology as your account.',
			defaultClient: 'the MCP client',
			requestedAccess: 'Requested access',
			cancel: 'Cancel',
			authorize: 'Authorize',
			authorizing: 'Authorizing…',
			couldNotComplete: 'Could not complete authorization.',
			missingCallback: 'Missing callback.',
			invalidCallback: 'Invalid callback.',
		},
		admin: {
			users: 'Users',
			sso: 'Single Sign-On',
		},
	},
};

export default messages;
