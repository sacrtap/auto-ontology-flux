// SPDX-FileCopyrightText: Copyright (c) 2024-2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { roles, type PermissionRequest } from '@/auth/auth-access';
import { Role } from '@/enums/auth';
import type { ResolvedUser } from '@/auth/resolve-user';

export type { PermissionRequest };

/**
 * Is every resource/action in `requested` listed in the token's ceiling?
 *
 * The ceiling is a plain resource → actions map, so membership is the whole
 * check; a resource missing from it is not allowed.
 */
const withinCeiling = (ceiling: Record<string, string[]>, requested: PermissionRequest): boolean =>
	Object.entries(requested).every(([resource, value]) => {
		if (!value) return true;
		// A request may name one action list or `{actions, connector}`; the
		// ceiling only needs to contain the actions themselves.
		const actions: readonly string[] = Array.isArray(value)
			? value
			: (value as { actions: readonly string[] }).actions;
		return actions.every((action) => ceiling[resource]?.includes(action) === true);
	});

/**
 * Does this user hold the requested permission(s)?
 *
 * Checks the role's access-control statements in memory (no DB / network) via
 * the same `authorize()` Better Auth's client `checkRolePermission` uses. We
 * check by the role we already resolved (see `resolveUser`) rather than re-
 * reading it by user id — the role is authoritative for the current request and
 * this avoids a redundant lookup.
 *
 * A machine credential may also carry a permission ceiling (see
 * `MCP_KEY_PERMISSIONS`); when it does, the role still has to allow the request
 * and so does the ceiling. That is what keeps a leaked read-only MCP key from
 * reaching a write route on an admin's behalf.
 *
 * The default connector is AND: every requested resource/action must be allowed.
 */
export function userCan(user: ResolvedUser, permissions: PermissionRequest): boolean {
	if (!user.role) return false;
	const role = roles[user.role as Role];
	if (!role) return false;
	if (role.authorize(permissions).success !== true) return false;
	if (!user.permissions) return true;
	return withinCeiling(user.permissions, permissions);
}
