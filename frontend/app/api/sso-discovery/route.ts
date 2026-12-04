// SPDX-FileCopyrightText: Copyright (c) 2024-2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { NextResponse } from 'next/server';
import { withPermission } from '@/auth/with-auth';
import { jsonApiError } from '@/lib/server/apiErrors';

const DISCOVERY_TIMEOUT_MS = 8000;

/**
 * Resolve an OIDC issuer's discovery document, admin-only.
 *
 * The document is fetched server-side and relayed as the endpoints the SSO
 * registration form needs.
 *
 * Resolving the endpoints here (instead of letting Better Auth's SSO plugin
 * auto-discover from the issuer) lets us register providers with
 * `skipDiscovery: true`. For public IdPs that path requires no `trustedOrigins`
 * entry, so admins can add any provider without per-provider config.
 *
 * Gated on sso:manage (admin) — it's an outbound fetch proxy.
 */
export const GET = withPermission({ sso: ['manage'] })(async (request) => {
	const issuer = new URL(request.url).searchParams.get('issuer')?.trim();
	if (!issuer) {
		return jsonApiError(400, 'missingIssuerParameter');
	}

	let issuerUrl: URL;
	try {
		issuerUrl = new URL(issuer);
	} catch {
		return jsonApiError(400, 'invalidIssuerUrl');
	}
	if (issuerUrl.protocol !== 'https:') {
		return jsonApiError(400, 'issuerMustUseHttps');
	}

	const discoveryEndpoint = `${issuer.replace(/\/$/, '')}/.well-known/openid-configuration`;

	const controller = new AbortController();
	const timeout = setTimeout(() => controller.abort(), DISCOVERY_TIMEOUT_MS);
	let doc: Record<string, unknown>;
	try {
		const res = await fetch(discoveryEndpoint, {
			signal: controller.signal,
			headers: { accept: 'application/json' },
		});
		if (!res.ok) {
			return jsonApiError(502, 'discoveryRequestFailed', { status: res.status });
		}
		doc = (await res.json()) as Record<string, unknown>;
	} catch (error) {
		const aborted = error instanceof Error && error.name === 'AbortError';
		return jsonApiError(
			504,
			aborted ? 'discoveryRequestTimedOut' : 'discoveryEndpointUnreachable',
		);
	} finally {
		clearTimeout(timeout);
	}

	// Minimum endpoints required to register and complete an OIDC login.
	for (const key of ['issuer', 'authorization_endpoint', 'token_endpoint'] as const) {
		if (typeof doc[key] !== 'string') {
			return jsonApiError(502, 'discoveryDocumentMissing', { key });
		}
	}

	// The pass-through fields keep the names OpenID Connect Discovery gives
	// them, so this route relays the document rather than re-spelling it;
	// `discovery_endpoint` is the one field we add ourselves. Better Auth's
	// `oidcConfig` wants camelCase — `api/auth.ts` maps into it at the call.
	return NextResponse.json({
		issuer: doc.issuer,
		authorization_endpoint: doc.authorization_endpoint,
		token_endpoint: doc.token_endpoint,
		userinfo_endpoint: typeof doc.userinfo_endpoint === 'string' ? doc.userinfo_endpoint : null,
		jwks_uri: typeof doc.jwks_uri === 'string' ? doc.jwks_uri : null,
		discovery_endpoint: discoveryEndpoint,
	});
});
