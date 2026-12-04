// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';

import { readMcpEndpoint } from './mcp';
import { buildMcpSnippets } from './mcpSnippets';

describe('readMcpEndpoint', () => {
	it('appends /mcp to the configured public origin', () => {
		const previous = process.env.AUTO_ONTOLOGY_MCP_PUBLIC_URL;
		process.env.AUTO_ONTOLOGY_MCP_PUBLIC_URL = 'https://mcp.example.com/';
		try {
			expect(readMcpEndpoint()).toEqual({
				url: 'https://mcp.example.com/mcp',
				configured: true,
			});
		} finally {
			process.env.AUTO_ONTOLOGY_MCP_PUBLIC_URL = previous;
		}
	});

	it('falls back to the local default and says it is unconfigured', () => {
		const previous = process.env.AUTO_ONTOLOGY_MCP_PUBLIC_URL;
		delete process.env.AUTO_ONTOLOGY_MCP_PUBLIC_URL;
		try {
			expect(readMcpEndpoint()).toEqual({
				url: 'http://localhost:3003/mcp',
				configured: false,
			});
		} finally {
			if (previous !== undefined) process.env.AUTO_ONTOLOGY_MCP_PUBLIC_URL = previous;
		}
	});

	it('trims and de-slashes a padded, trailing-slash origin', () => {
		const previous = process.env.AUTO_ONTOLOGY_MCP_PUBLIC_URL;
		process.env.AUTO_ONTOLOGY_MCP_PUBLIC_URL = '  https://mcp.example.com/  ';
		try {
			expect(readMcpEndpoint()).toEqual({
				url: 'https://mcp.example.com/mcp',
				configured: true,
			});
		} finally {
			process.env.AUTO_ONTOLOGY_MCP_PUBLIC_URL = previous;
		}
	});

	it('treats a whitespace-only origin as unset', () => {
		const previous = process.env.AUTO_ONTOLOGY_MCP_PUBLIC_URL;
		process.env.AUTO_ONTOLOGY_MCP_PUBLIC_URL = '   ';
		try {
			expect(readMcpEndpoint()).toEqual({
				url: 'http://localhost:3003/mcp',
				configured: false,
			});
		} finally {
			if (previous !== undefined) process.env.AUTO_ONTOLOGY_MCP_PUBLIC_URL = previous;
		}
	});

	it('refuses an origin with no scheme, naming the variable and the value', () => {
		const previous = process.env.AUTO_ONTOLOGY_MCP_PUBLIC_URL;
		process.env.AUTO_ONTOLOGY_MCP_PUBLIC_URL = 'mcp.example.com';
		try {
			// better-auth throws a bare "MCP resource must be an absolute URL"
			// and 500s every route, `/api/health` included. This message has to
			// name the setting an operator can fix.
			expect(() => readMcpEndpoint()).toThrow(/AUTO_ONTOLOGY_MCP_PUBLIC_URL/);
			expect(() => readMcpEndpoint()).toThrow(/"mcp\.example\.com"/);
		} finally {
			process.env.AUTO_ONTOLOGY_MCP_PUBLIC_URL = previous;
		}
	});

	it('refuses a non-http scheme', () => {
		const previous = process.env.AUTO_ONTOLOGY_MCP_PUBLIC_URL;
		process.env.AUTO_ONTOLOGY_MCP_PUBLIC_URL = 'ftp://mcp.example.com';
		try {
			expect(() => readMcpEndpoint()).toThrow(/absolute http\(s\) URL/);
		} finally {
			process.env.AUTO_ONTOLOGY_MCP_PUBLIC_URL = previous;
		}
	});
});

describe('buildMcpSnippets', () => {
	const endpoint = 'https://mcp.example.com/mcp';
	const token = 'auto_ontology_abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUV';

	it('puts the endpoint in every client snippet', () => {
		const snippets = buildMcpSnippets(endpoint);
		expect(snippets.map((snippet) => snippet.id)).toEqual([
			'cursor',
			'claudeCode',
			'opencode',
			'codex',
		]);
		for (const snippet of snippets) {
			expect(snippet.code).toContain(endpoint);
		}
	});

	it('emits a Cursor mcpServers entry that parses', () => {
		const cursor = buildMcpSnippets(endpoint).find((snippet) => snippet.id === 'cursor');
		expect(JSON.parse(cursor!.code)).toEqual({
			mcpServers: { 'auto-ontology': { url: endpoint } },
		});
	});

	it('emits an OpenCode remote server entry that parses', () => {
		const opencode = buildMcpSnippets(endpoint).find((snippet) => snippet.id === 'opencode');
		expect(JSON.parse(opencode!.code)).toEqual({
			$schema: 'https://opencode.ai/config.json',
			mcp: { servers: { 'auto-ontology': { type: 'remote', url: endpoint } } },
		});
	});

	it('emits a single Codex TOML table with the url', () => {
		const codex = buildMcpSnippets(endpoint).find((snippet) => snippet.id === 'codex');
		expect(codex!.code).toBe(`[mcp_servers.auto-ontology]\nurl = "${endpoint}"`);
	});

	it('carries the key as the last path segment in url mode', () => {
		const snippets = buildMcpSnippets(endpoint, { token, mode: 'url' });
		const keyed = `${endpoint}/${token}`;
		for (const snippet of snippets) {
			expect(snippet.code).toContain(keyed);
			expect(snippet.copyable).toBe(true);
		}
		expect(JSON.parse(snippets[0].code)).toEqual({
			mcpServers: { 'auto-ontology': { url: keyed } },
		});
		expect(snippets[3].code).toBe(`[mcp_servers.auto-ontology]\nurl = "${keyed}"`);
	});

	it('carries the key in an Authorization header in header mode', () => {
		const snippets = buildMcpSnippets(endpoint, { token, mode: 'header' });
		const authorization = `Bearer ${token}`;
		expect(JSON.parse(snippets[0].code)).toEqual({
			mcpServers: {
				'auto-ontology': { url: endpoint, headers: { Authorization: authorization } },
			},
		});
		expect(JSON.parse(snippets[2].code)).toEqual({
			$schema: 'https://opencode.ai/config.json',
			mcp: {
				servers: {
					'auto-ontology': {
						type: 'remote',
						url: endpoint,
						headers: { Authorization: authorization },
					},
				},
			},
		});
		expect(snippets[1].code).toBe(
			`claude mcp add --transport http auto-ontology ${endpoint} --header "Authorization: ${authorization}"`,
		);
		expect(snippets[3].code).toBe(
			`[mcp_servers.auto-ontology]\nurl = "${endpoint}"\nhttp_headers = { "Authorization" = "${authorization}" }`,
		);
	});

	it('substitutes a placeholder and forbids copying once the key is unknown', () => {
		for (const mode of ['url', 'header'] as const) {
			const snippets = buildMcpSnippets(endpoint, { token: null, mode });
			for (const snippet of snippets) {
				expect(snippet.code).toContain('MCP_KEY');
				// A pasted placeholder would only fail later; the page disables copy.
				expect(snippet.copyable).toBe(false);
			}
		}
	});

	it('keeps the OAuth-only form copyable without a key', () => {
		const snippets = buildMcpSnippets(endpoint, { token: null, mode: 'oauth' });
		for (const snippet of snippets) {
			expect(snippet.copyable).toBe(true);
			expect(snippet.code).not.toContain('MCP_KEY');
			expect(snippet.code).not.toContain('Authorization');
		}
	});

	it('never doubles the slash when the origin had a trailing one', () => {
		const previous = process.env.AUTO_ONTOLOGY_MCP_PUBLIC_URL;
		process.env.AUTO_ONTOLOGY_MCP_PUBLIC_URL = 'https://mcp.example.com//';
		try {
			expect(readMcpEndpoint().url).toBe('https://mcp.example.com/mcp');
		} finally {
			process.env.AUTO_ONTOLOGY_MCP_PUBLIC_URL = previous;
		}
	});
});
