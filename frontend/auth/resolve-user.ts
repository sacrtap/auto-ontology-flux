// SPDX-FileCopyrightText: Copyright (c) 2024-2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Resolve the Auto Ontology user behind a request, for handlers that accept both browser
// and service callers.
//
// Four credentials are accepted, in order:
//   1. A Better Auth session cookie (browser).
//   2. A Auto Ontology API token, `x-api-key: auto_ontology_...` (scripts, CI — see auth/api-token.ts).
//      Checked before the SSO bearer because both may arrive as `Authorization:
//      Bearer`, and only the API-token path recognises the `auto_ontology_` prefix.
//   3. A Auto Ontology-issued OAuth access token (an MCP client whose user signed in
//      through Auto Ontology — see auth/oauth-token.ts). Opaque like an API token, so it
//      is checked after that path has claimed the `auto_ontology_` prefix.
//   4. An SSO id token (e.g. AI-Q), which authenticates with the same NVIDIA SSO
//      identity but has no Auto Ontology session, so it is mapped to the Auto Ontology user sharing
//      the token's email, falling back to the SSO account link by subject.
//
// Machine credentials (2 and 3) also carry what the MCP server needs to attribute
// a session — see `resolvePrincipalFromHeaders`.

import { headers } from 'next/headers';
import { getCurrentSession } from '@/auth/auth-guards';
import { extractApiToken, verifyApiToken, type TokenPermissions } from '@/auth/api-token';
import { extractOAuthToken, verifyOAuthToken } from '@/auth/oauth-token';
import { verifyBearer } from '@/auth/bearer';
import { getPrisma } from '@/lib/prisma';

export type ResolvedUser = {
	id: string;
	role: string | null;
	/**
	 * Ceiling on top of the role, present only for machine credentials that were
	 * minted with one (the MCP key). Absent means "the role is the whole story".
	 */
	permissions?: TokenPermissions;
};

/**
 * A machine caller, with the grant metadata FastMCP uses to attribute its
 * session. Not produced for browser sessions or SSO bearers: those are not
 * credentials the MCP endpoint accepts.
 */
export type RequestPrincipal = {
	user: ResolvedUser;
	/** `api-key:<key id>` for a token, the OAuth client id otherwise. */
	clientId: string;
	/** Space-separated scopes; `api-key` for a token, the granted scope otherwise. */
	scope: string;
};

/**
 * Resolve a machine credential from the request headers — an API token or a
 * Auto Ontology-issued OAuth access token. Returns null when neither is presented or
 * the one presented no longer resolves to a live user.
 */
export async function resolvePrincipalFromHeaders(
	requestHeaders: Headers,
): Promise<RequestPrincipal | null> {
	// A Auto Ontology token is unambiguous, so presenting one settles which credential is
	// being offered: a revoked or expired token is a 401, not an invitation to
	// try it again as an SSO id token (which would only log a confusing "not a
	// decodable JWT" on the way to the same answer).
	if (extractApiToken(requestHeaders)) {
		const token = await verifyApiToken(requestHeaders);
		if (!token) return null;
		return {
			user: {
				id: token.id,
				role: token.role,
				...(token.permissions ? { permissions: token.permissions } : {}),
			},
			clientId: `api-key:${token.keyId}`,
			scope: 'api-key',
		};
	}

	// Likewise settled by shape: an opaque bearer cannot be an SSO id token, so
	// there is nothing to fall through to.
	if (extractOAuthToken(requestHeaders)) {
		const token = await verifyOAuthToken(requestHeaders);
		if (!token) return null;
		return {
			user: { id: token.id, role: token.role },
			clientId: token.clientId,
			scope: token.scope,
		};
	}

	return null;
}

/**
 * Resolve the Auto Ontology user behind the current request — from the session cookie, a
 * Auto Ontology API token, a Auto Ontology-issued OAuth access token, or a verified SSO bearer token
 * (matched by email, then by SSO account subject). Returns null when the caller
 * is unauthenticated or has no matching Auto Ontology user. This is the single entry point
 * browser, script, and service callers all go through, so every protected API
 * accepts any of the four credentials.
 */
export async function resolveUser(): Promise<ResolvedUser | null> {
	const session = await getCurrentSession();
	if (session?.user.id) return { id: session.user.id, role: session.user.role ?? null };

	const requestHeaders = await headers();

	const principal = await resolvePrincipalFromHeaders(requestHeaders);
	if (principal) return principal.user;

	const bearer = await verifyBearer(requestHeaders);
	if (!bearer) return null;

	const prisma = getPrisma();

	if (bearer.email) {
		const user = await prisma.user.findFirst({
			where: { email: bearer.email },
			select: { id: true, role: true },
		});
		if (user) return { id: user.id, role: user.role };
	}

	if (bearer.subject) {
		const account = await prisma.account.findFirst({
			where: { accountId: bearer.subject },
			select: { user: { select: { id: true, role: true } } },
		});
		if (account?.user) return { id: account.user.id, role: account.user.role };
	}

	return null;
}

/**
 * Convenience wrapper returning just the resolved user id (or null). See
 * {@link resolveUser}.
 */
export async function resolveUserId(): Promise<string | null> {
	return (await resolveUser())?.id ?? null;
}
