// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/**
 * Where agents reach this deployment's MCP server.
 *
 * One reader for the whole app: `auth/auth.ts` binds OAuth access tokens to this
 * URL as their audience, and the Settings page shows the same string to copy.
 * Two derivations would let the page advertise an address the server rejects.
 *
 * Import from server components; the page reads it on the server so the value
 * is the deployed one rather than whatever the browser happens to guess.
 */

/** Path of the MCP endpoint. Clients dial `{origin}/mcp`, not the origin. */
export const MCP_ENDPOINT_PATH = '/mcp';

/** The server's own name, as its config keys and tool prefix should read. */
export const MCP_SERVER_NAME = 'auto-ontology';

/** Bind address the MCP package defaults to (`mcp/auto_ontology_mcp/config.py`). */
export const DEFAULT_MCP_PUBLIC_URL = 'http://localhost:3003';

/** Private claim names the MCP server reads from `/api/mcp/identity`. */
export const MCP_CLIENT_ID_CLAIM = 'urn:auto-ontology:oauth:client_id';
export const MCP_SCOPE_CLAIM = 'urn:auto-ontology:oauth:scope';

/** Metadata marker that identifies a key minted for the MCP endpoint. */
export const MCP_KEY_METADATA_KIND = 'mcp';

/**
 * Everything the MCP tool surface needs to reach: the seven catalog reads, the
 * two chat-backed tools, and `check_readiness`' connection read. Deliberately no
 * write action — a leaked MCP key must not be able to change the catalog.
 */
export const MCP_KEY_PERMISSIONS = {
	catalog: ['read'],
	chat: ['use'],
	connection: ['read'],
} as const;

/**
 * The URL an agent dials. With a key, the key is the last path segment:
 * `{origin}/mcp/<key>`. Without one the bare `/mcp` keeps the OAuth flow.
 */
export const buildKeyedMcpUrl = (endpoint: string, key: string | null): string =>
	key ? `${endpoint}/${key}` : endpoint;

/** Build-time stand-in, so a static build never bakes in a developer's host. */
const BUILD_PHASE_MCP_PUBLIC_URL = 'https://mcp.invalid';

/**
 * Refuse an origin that cannot be an OAuth audience.
 *
 * `better-auth`'s MCP plugin parses this value on every request and throws when
 * it is not an absolute URL; because `auth/auth.ts` is imported by the proxy,
 * that throw 500s every route — `/api/health` included, so the readiness probe
 * never passes. Throwing here instead names the setting to fix. Falling back to
 * the default would be worse: tokens would be audience-bound to an origin no
 * client dials, and the deployment would look healthy while MCP never works.
 */
const requireAbsoluteHttpUrl = (name: string, value: string): string => {
	let parsed: URL | null = null;
	try {
		parsed = new URL(value);
	} catch {
		parsed = null;
	}
	if (!parsed || (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')) {
		throw new Error(
			`${name} must be an absolute http(s) URL (Helm: mcpPublicUrl), got ${JSON.stringify(value)}. ` +
				`Set it to the origin clients reach, for example https://mcp.example.com: ` +
				`OAuth tokens are audience-bound to that origin's ${MCP_ENDPOINT_PATH}.`,
		);
	}
	return value;
};

/**
 * Public MCP origin without `/mcp`, or `null` when the deployment did not set
 * one. An empty or whitespace-only value counts as unset, and a configured
 * value that is not an absolute http(s) URL throws — see
 * {@link requireAbsoluteHttpUrl}.
 */
export const readMcpPublicUrl = (): string | null => {
	// Trim before testing: `"  "` is unset, and a padded-but-valid URL should
	// not reach `new URL` with a leading space and fail there. The Python
	// reader strips the same way (`mcp/auto_ontology_mcp/config.py`).
	const configured = process.env.AUTO_ONTOLOGY_MCP_PUBLIC_URL?.trim().replace(/\/+$/, '');
	if (configured) return requireAbsoluteHttpUrl('AUTO_ONTOLOGY_MCP_PUBLIC_URL', configured);
	if (process.env.NEXT_PHASE === 'phase-production-build') return BUILD_PHASE_MCP_PUBLIC_URL;
	return null;
};

export type McpEndpoint = {
	/** The URL clients dial, always with the endpoint path appended. */
	url: string;
	/** False when `url` came from the built-in default rather than config. */
	configured: boolean;
};

export const readMcpEndpoint = (): McpEndpoint => {
	const publicUrl = readMcpPublicUrl();
	return {
		url: `${publicUrl ?? DEFAULT_MCP_PUBLIC_URL}${MCP_ENDPOINT_PATH}`,
		configured: publicUrl !== null,
	};
};
