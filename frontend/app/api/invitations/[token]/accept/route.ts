// SPDX-FileCopyrightText: Copyright (c) 2024-2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { NextResponse } from 'next/server';
import { withPublic } from '@/auth/with-auth';
import { acceptInvitation } from '@/lib/invitations';
import { jsonApiError } from '@/lib/server/apiErrors';

type RouteContext = { params: Promise<{ token: string }> };

// Redeem an invite: join creates the account, reset updates the existing
// password. Public — the unguessable token is the credential. One-shot.
export const POST = withPublic<RouteContext>(async (request, { params }) => {
	const { token } = await params;
	if (!token) {
		return jsonApiError(404, 'invitationInvalidOrExpired');
	}

	let body: { password?: unknown };
	try {
		const parsed: unknown = await request.json();
		if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
			return jsonApiError(400, 'jsonBodyRequired');
		}
		body = parsed as { password?: unknown };
	} catch {
		return jsonApiError(400, 'jsonBodyRequired');
	}

	const password = typeof body.password === 'string' ? body.password : '';
	if (!password) {
		return jsonApiError(400, 'passwordRequired');
	}

	const result = await acceptInvitation(token, password);
	if ('errorKey' in result) {
		return jsonApiError(result.status, result.errorKey, result.values);
	}
	return NextResponse.json({ email: result.email });
});
