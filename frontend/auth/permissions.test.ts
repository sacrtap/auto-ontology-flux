// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';

import { userCan } from './permissions';

describe('userCan', () => {
	it('allows what the role allows when the credential has no ceiling', () => {
		expect(userCan({ id: 'u', role: 'admin' }, { catalog: ['read'] })).toBe(true);
		expect(userCan({ id: 'u', role: 'admin' }, { catalog: ['edit'] })).toBe(true);
	});

	it('refuses a role that does not allow the action', () => {
		expect(userCan({ id: 'u', role: 'viewer' }, { catalog: ['edit'] })).toBe(false);
	});

	it('refuses an unknown or absent role', () => {
		expect(userCan({ id: 'u', role: null }, { catalog: ['read'] })).toBe(false);
		expect(userCan({ id: 'u', role: 'nonsense' }, { catalog: ['read'] })).toBe(false);
	});

	it('lets a read-only ceiling through on a read the role allows', () => {
		const user = {
			id: 'u',
			role: 'admin',
			permissions: { catalog: ['read'], chat: ['use'], connection: ['read'] },
		};
		expect(userCan(user, { catalog: ['read'] })).toBe(true);
		expect(userCan(user, { chat: ['use'] })).toBe(true);
	});

	it('stops an admin credential from writing through a read-only ceiling', () => {
		const user = { id: 'u', role: 'admin', permissions: { catalog: ['read'] } };
		expect(userCan(user, { catalog: ['edit'] })).toBe(false);
		expect(userCan(user, { conversation: ['write'] })).toBe(false);
	});

	it('refuses a request naming an action the role allows but the ceiling omits', () => {
		const user = { id: 'u', role: 'admin', permissions: { catalog: ['read'] } };
		expect(userCan(user, { catalog: ['read', 'edit'] })).toBe(false);
	});

	it('treats an empty ceiling as no access', () => {
		expect(userCan({ id: 'u', role: 'admin', permissions: {} }, { catalog: ['read'] })).toBe(
			false,
		);
	});
});
