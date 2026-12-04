// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Who is behind this bearer credential, for the MCP resource server.
//
// The MCP server verifies every call before running a tool, and it accepts two
// kinds of credential: a Auto Ontology API key (what Settings > MCP Integration
// mints, and what a keyed URL carries) and an OAuth access token (what an
// interactively signed-in MCP client holds). UserInfo answers only the second,
// so this endpoint answers both in the shape the verifier already parses: `sub`
// plus the private client-id and scope claims.
//
// Public, because the caller has no session — the bearer is the whole question.
// It never mints anything, so there is nothing a leaked response could authorise
// beyond what the presented credential already could.

import { NextResponse } from 'next/server';
import { resolvePrincipalFromHeaders } from '@/auth/resolve-user';
import { withPublic } from '@/auth/with-auth';
import { MCP_CLIENT_ID_CLAIM, MCP_SCOPE_CLAIM } from '@/lib/mcp';

const invalid = () =>
	NextResponse.json(
		{ error: 'invalid_token' },
		{ status: 401, headers: { 'Cache-Control': 'no-store' } },
	);

export const GET = withPublic(async (req) => {
	// `req.headers`, not `next/headers`: this route exists for the bearer it was
	// called with, and a session cookie is deliberately not consulted.
	const principal = await resolvePrincipalFromHeaders(new Headers(req.headers));
	if (!principal) return invalid();

	return NextResponse.json(
		{
			sub: principal.user.id,
			[MCP_CLIENT_ID_CLAIM]: principal.clientId,
			[MCP_SCOPE_CLAIM]: principal.scope,
			role: principal.user.role,
			permissions: principal.user.permissions ?? null,
		},
		{ headers: { 'Cache-Control': 'no-store' } },
	);
});
