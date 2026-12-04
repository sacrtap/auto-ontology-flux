// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/**
 * Copy-ready MCP client configurations, one per supported harness.
 *
 * Pure and framework-free so the Settings page and its test generate the same
 * strings. Two ways to carry the credential, because clients differ:
 *
 * - `url`: the key is the last path segment (`…/mcp/<key>`). The MCP server
 *   turns it into the bearer header, so nothing else has to be configured.
 * - `header`: the endpoint plus an `Authorization: Bearer` header, for a caller
 *   who would rather keep the secret out of the URL (shell history, process
 *   listings, the client's own config in a shared repository).
 * - `oauth`: the bare endpoint; the client signs in through Auto Ontology itself.
 *
 * The two keyed forms are exact when the plaintext key is known. The page only
 * knows it right after minting one — it is stored hashed — so `token` may be
 * null, in which case the snippet carries a placeholder and the page disables
 * copying: a pasted placeholder config would only fail later.
 */

import { buildKeyedMcpUrl, MCP_SERVER_NAME } from './mcp';

export type McpClientId = 'cursor' | 'claudeCode' | 'opencode' | 'codex';

/**
 * How the credential travels: none (`oauth`, the client signs in itself), in the
 * path (`url`), or in the `Authorization` header (`header`).
 */
export type McpCredentialMode = 'oauth' | 'url' | 'header';

export type McpSnippet = {
	id: McpClientId;
	code: string;
	language: 'json' | 'shell' | 'toml';
	/** False when the snippet still contains {@link MCP_KEY_PLACEHOLDER}. */
	copyable: boolean;
};

/** What a snippet shows in place of a key nobody can read any more. */
export const MCP_KEY_PLACEHOLDER = '<MCP_KEY>';

export type McpSnippetOptions = {
	/** The plaintext key, when this page just minted one. */
	token?: string | null;
	mode?: McpCredentialMode;
};

const bearer = (token: string | null): string => `Bearer ${token ?? MCP_KEY_PLACEHOLDER}`;

export const buildMcpSnippets = (
	endpoint: string,
	{ token = null, mode = 'oauth' }: McpSnippetOptions = {},
): McpSnippet[] => {
	const url =
		mode === 'url' ? buildKeyedMcpUrl(endpoint, token ?? MCP_KEY_PLACEHOLDER) : endpoint;
	const authorization = mode === 'header' ? { Authorization: bearer(token) } : null;
	// Only the no-credential form is exact without the plaintext.
	const copyable = mode === 'oauth' || token !== null;

	return [
		{
			id: 'cursor',
			language: 'json',
			copyable,
			// Serialized, not templated: an endpoint with a quote or backslash still
			// produces valid JSON to paste.
			code: JSON.stringify(
				{
					mcpServers: {
						[MCP_SERVER_NAME]: authorization
							? { url, headers: authorization }
							: { url },
					},
				},
				null,
				2,
			),
		},
		{
			id: 'claudeCode',
			language: 'shell',
			copyable,
			code: authorization
				? `claude mcp add --transport http ${MCP_SERVER_NAME} ${url} --header "Authorization: ${authorization.Authorization}"`
				: `claude mcp add --transport http ${MCP_SERVER_NAME} ${url}`,
		},
		{
			id: 'opencode',
			language: 'json',
			copyable,
			code: JSON.stringify(
				{
					$schema: 'https://opencode.ai/config.json',
					mcp: {
						servers: {
							[MCP_SERVER_NAME]: authorization
								? { type: 'remote', url, headers: authorization }
								: { type: 'remote', url },
						},
					},
				},
				null,
				2,
			),
		},
		{
			id: 'codex',
			language: 'toml',
			copyable,
			// `auto-ontology` is a valid TOML bare key (letters, digits, `-`, `_`).
			code: authorization
				? `[mcp_servers.${MCP_SERVER_NAME}]\nurl = "${url}"\nhttp_headers = { "Authorization" = "${authorization.Authorization}" }`
				: `[mcp_servers.${MCP_SERVER_NAME}]\nurl = "${url}"`,
		},
	];
};
