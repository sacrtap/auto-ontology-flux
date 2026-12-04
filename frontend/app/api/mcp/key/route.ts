// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// The MCP key: one API token per user, minted for the MCP endpoint.
//
// It is deliberately not a second table. The key is an ordinary API token with
// a permission ceiling (`MCP_KEY_PERMISSIONS`) and a metadata marker, so it
// shares the prefix, the hashed storage, the revocation row, and the "shown
// once" rule with every other token — and the MCP server verifies it through the
// same `/api/mcp/identity` path an OAuth access token uses.
//
// One per user, regenerated rather than accumulated: a page that listed several
// keys would invite leaving dead ones behind. Regenerating deletes the old row
// first, so the window where both exist is a single database statement away from
// none existing at all.

import { headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { auth } from '@/auth/auth';
import { getCurrentSession } from '@/auth/auth-guards';
import { withPermission } from '@/auth/with-auth';
import { apiTokenErrorResponse } from '@/lib/apiTokens';
import { jsonApiError } from '@/lib/server/apiErrors';
import { MCP_KEY_METADATA_KIND, MCP_KEY_PERMISSIONS } from '@/lib/mcp';

/** Name every MCP key carries; the list route identifies it by metadata, not name. */
export const MCP_KEY_NAME = 'MCP Integration';

type ApiKeyRecord = {
	id: string;
	start?: string | null;
	enabled: boolean;
	createdAt: Date | string;
	lastRequest?: Date | string | null;
	metadata?: unknown;
};

const iso = (value: Date | string | null | undefined): string | null => {
	if (value == null) return null;
	return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
};

/** A key minted by this route — i.e. not one the user created on the tokens page. */
export const isMcpKey = (key: ApiKeyRecord): boolean => {
	const metadata = key.metadata;
	if (typeof metadata !== 'object' || metadata === null) return false;
	return (metadata as Record<string, unknown>).kind === MCP_KEY_METADATA_KIND;
};

/** The fields the settings page renders. Never the hash, never the plaintext. */
export type McpKeySummary = {
	id: string;
	start: string | null;
	created_at: string;
	last_request: string | null;
};

export const toMcpKeySummary = (key: ApiKeyRecord): McpKeySummary => ({
	id: key.id,
	start: key.start ?? null,
	created_at: iso(key.createdAt) ?? new Date(0).toISOString(),
	last_request: iso(key.lastRequest),
});

/**
 * A routine token must not mint or revoke keys: that would let a leaked key
 * quietly issue its own successor and outlive its revocation.
 */
async function sessionUserId(): Promise<string | null> {
	const session = await getCurrentSession();
	return session?.user.id ?? null;
}

async function listMcpKeys(): Promise<ApiKeyRecord[]> {
	const { apiKeys } = await auth.api.listApiKeys({ headers: await headers() });
	return (apiKeys as unknown as ApiKeyRecord[]).filter((key) => key.enabled && isMcpKey(key));
}

async function revokeMcpKeys(): Promise<number> {
	const keys = await listMcpKeys();
	// `deleteApiKey` scopes to the session user; it takes the id, not an owner.
	for (const key of keys) {
		await auth.api.deleteApiKey({ body: { keyId: key.id }, headers: await headers() });
	}
	return keys.length;
}

// Summarise the caller's current MCP key, if any.
export const GET = withPermission({ apiToken: ['manage'] })(async () => {
	if (!(await sessionUserId())) return jsonApiError(403, 'sessionRequiredForTokenManagement');

	const [key] = await listMcpKeys();
	return NextResponse.json({ key: key ? toMcpKeySummary(key) : null }, { status: 200 });
});

// Mint a replacement MCP key, revoking the caller's previous one.
//
// The plaintext is returned exactly once. `permissions` is accepted only for
// server-side calls, which this is — hence no `headers`: the plugin would
// otherwise refuse to honour it and mint a key with the caller's full role.
export const POST = withPermission({ apiToken: ['manage'] })(async () => {
	const userId = await sessionUserId();
	if (!userId) return jsonApiError(403, 'sessionRequiredForTokenManagement');

	await revokeMcpKeys();

	// The plugin enforces rules of its own; relay a client mistake with its status
	// instead of letting it surface as a 500.
	let created;
	try {
		created = await auth.api.createApiKey({
			body: {
				userId,
				name: MCP_KEY_NAME,
				permissions: MCP_KEY_PERMISSIONS as unknown as Record<string, string[]>,
				metadata: { kind: MCP_KEY_METADATA_KIND },
			},
		});
	} catch (err) {
		const mapped = apiTokenErrorResponse(err);
		if (mapped) return mapped;
		throw err;
	}

	return NextResponse.json(
		{ key: toMcpKeySummary(created as unknown as ApiKeyRecord), token: created.key },
		{ status: 201 },
	);
});

// Revoke the caller's MCP key.
export const DELETE = withPermission({ apiToken: ['manage'] })(async () => {
	if (!(await sessionUserId())) return jsonApiError(403, 'sessionRequiredForTokenManagement');

	const revoked = await revokeMcpKeys();
	return NextResponse.json({ revoked }, { status: 200 });
});
