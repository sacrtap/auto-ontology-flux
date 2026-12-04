// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { z } from 'zod';
import {
	MODEL_CONFIG_VERSION,
	MODEL_KINDS,
	modelConfigBodySchema,
	providerTestBodySchema,
} from '@/lib/modelConfig';
import type { OpenApiRoute } from '@/types/openapi';

// Exported so route.ts enforces exactly what this spec advertises, rather than
// the two drifting apart.
export const modelConfigBody = modelConfigBodySchema;
export const providerTestBody = providerTestBodySchema;

const nullableNumber = () => z.number().nullable();
const nullableString = () => z.string().nullable();

const chatSettingsSchema = z.object({
	model: z.string(),
	api_style: z.enum(['nvidia', 'openai']).nullable(),
	temperature: nullableNumber(),
	max_tokens: nullableNumber(),
	timeout_s: nullableNumber(),
});

const embedSettingsSchema = z.object({
	model: z.string(),
	dimensions: nullableNumber(),
	batch_size: nullableNumber(),
	max_concurrent: nullableNumber(),
	timeout_s: nullableNumber(),
});

const rerankSettingsSchema = z.object({
	url: z.string(),
	model: z.string(),
	timeout_s: nullableNumber(),
});

const roleAssignmentSchema = z
	.object({ provider_id: z.string(), kind: z.enum(MODEL_KINDS) })
	.nullable();

const rolesSchema = z.object({
	REASONING: roleAssignmentSchema,
	NON_REASONING: roleAssignmentSchema,
	EMBED: roleAssignmentSchema,
	RERANK: roleAssignmentSchema,
});

/** A stored provider as the API returns it: the key is a boolean plus a hint. */
export const maskedProviderSchema = z.object({
	id: z.string(),
	name: z.string(),
	base_url: z.string(),
	api_key_set: z.boolean(),
	api_key_hint: nullableString(),
	created_at: z.string(),
	updated_at: z.string(),
	chat: chatSettingsSchema.nullable(),
	embed: embedSettingsSchema.nullable(),
	rerank: rerankSettingsSchema.nullable(),
});

export const maskedConfigSchema = z.object({
	version: z.literal(MODEL_CONFIG_VERSION),
	providers: z.array(maskedProviderSchema),
	roles: rolesSchema,
});

export const effectiveRoleSchema = z.object({
	source: z.enum(['database', 'environment', 'builtin']),
	endpoint: z.string(),
	model: z.string(),
	key_set: z.boolean(),
	provider_id: nullableString(),
	kind: z.enum(MODEL_KINDS),
});

export const effectiveConfigSchema = z.object({
	REASONING: effectiveRoleSchema,
	NON_REASONING: effectiveRoleSchema,
	EMBED: effectiveRoleSchema,
	RERANK: effectiveRoleSchema,
});

export const providerTestResultSchema = z.object({
	ok: z.boolean(),
	latency_ms: z.number(),
	status: nullableNumber(),
	dimensions: nullableNumber().optional(),
	error: nullableString(),
});

export const openapi: OpenApiRoute = {
	get: {
		responses: {
			200: {
				description:
					'The stored providers and role assignments. API keys are never ' +
					'returned: `api_key_set` says one is stored and `api_key_hint` its ' +
					'last four characters.',
				schema: maskedConfigSchema,
			},
		},
	},
	put: {
		body: {
			description:
				'The full provider list and role assignments to store. A provider that ' +
				'omits `api_key` (or sends an empty one) keeps the key already stored ' +
				'for its id. `EMBED` must point at an embed provider whose last probe ' +
				'reported 2048 dimensions.',
			schema: modelConfigBody,
		},
		responses: {
			200: {
				description: 'The stored configuration, masked the same way as the GET.',
				schema: maskedConfigSchema,
			},
			400: {
				description:
					'Body is not JSON or fails validation. `error` names the failure and ' +
					'`field` points at it (`providers.<index>…`, `roles.EMBED`).',
			},
		},
	},
};
