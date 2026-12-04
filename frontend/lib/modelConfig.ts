// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/**
 * Types, validation and secret-masking for Settings > Model Configuration.
 *
 * The whole configuration is one JSON row in the `configurations` table (key
 * `model_config`, version 1). The Python resolver
 * (`auto_ontology/infra/model_settings.py`) reads the same row and re-checks
 * every invariant here; this module is the write-side gate, so a save that
 * passes must be one the backend can load without falling back to env vars.
 *
 * An API key must never leave the server: reads go through `maskConfig`, which
 * replaces it with `api_key_set` + `api_key_hint`. A PUT that omits or blanks
 * `api_key` keeps the key already stored for that provider id, which is what
 * lets the UI round-trip a provider without ever holding the secret.
 *
 * Free of Prisma and Next-runtime imports: the OpenAPI generator and the
 * client components both import it.
 */

import { z } from 'zod';

/** Key in the `configurations` table, shared with the Python reader. */
export const MODEL_CONFIG_KEY = 'model_config';

/** Schema version of the stored document. */
export const MODEL_CONFIG_VERSION = 1;

export const MODEL_KINDS = ['chat', 'embed', 'rerank'] as const;
export type ModelKind = (typeof MODEL_KINDS)[number];

export const MODEL_ROLES = ['REASONING', 'NON_REASONING', 'EMBED', 'RERANK'] as const;
export type ModelRole = (typeof MODEL_ROLES)[number];

/** The kind block a role may point at. Fixed by the Python resolver. */
export const MODEL_ROLE_KIND: Record<ModelRole, ModelKind> = {
	REASONING: 'chat',
	NON_REASONING: 'chat',
	EMBED: 'embed',
	RERANK: 'rerank',
};

/**
 * Width of the pgvector columns (`auto_ontology/vdb/postgres.py`). An embed
 * provider reporting anything else cannot populate them, so assigning it to
 * the EMBED role is refused here rather than failing later at ingest.
 */
export const EMBED_DIMENSIONS = 2048;

export const CHAT_API_STYLES = ['nvidia', 'openai'] as const;
export type ChatApiStyle = (typeof CHAT_API_STYLES)[number];

/*
 * Display-only defaults, mirrored from the Python fallbacks. They label blank
 * form fields so an admin can see what "leave it empty" means; resolution
 * itself always happens in the Python resolver, never here.
 */
export const CHAT_DEFAULT_TIMEOUT_S = 120;
export const EMBED_DEFAULT_BATCH_SIZE = 32;
export const EMBED_DEFAULT_MAX_CONCURRENT = 32;
export const EMBED_DEFAULT_TIMEOUT_S = 600;
export const RERANK_DEFAULT_TIMEOUT_S = 30;

const isHttpUrl = (value: string): boolean => {
	try {
		const url = new URL(value);
		return url.protocol === 'http:' || url.protocol === 'https:';
	} catch {
		return false;
	}
};

const optionalNumber = <Schema extends z.ZodNumber>(schema: Schema) =>
	schema.nullable().default(null);

export const chatSettingsSchema = z.object({
	model: z.string().trim().min(1),
	/** `null` keeps the prefix-based choice between ChatNVIDIA and ChatOpenAI. */
	api_style: z.enum(CHAT_API_STYLES).nullable().default(null),
	temperature: optionalNumber(z.number().min(0).max(2)),
	max_tokens: optionalNumber(z.number().int().positive()),
	timeout_s: optionalNumber(z.number().positive()),
});

export const embedSettingsSchema = z.object({
	model: z.string().trim().min(1),
	/** Last successful probe, informational; the EMBED guard reads it. */
	dimensions: optionalNumber(z.number().int().positive()),
	batch_size: optionalNumber(z.number().int().positive()),
	max_concurrent: optionalNumber(z.number().int().positive()),
	timeout_s: optionalNumber(z.number().positive()),
});

export const rerankSettingsSchema = z.object({
	url: z.string().trim().refine(isHttpUrl),
	model: z.string().trim().min(1),
	timeout_s: optionalNumber(z.number().positive()),
});

export type ChatSettings = z.infer<typeof chatSettingsSchema>;
export type EmbedSettings = z.infer<typeof embedSettingsSchema>;
export type RerankSettings = z.infer<typeof rerankSettingsSchema>;

/** What the PUT handler accepts for one provider; the server owns ids/timestamps. */
export const modelProviderInputSchema = z
	.object({
		id: z.string().trim().min(1).optional(),
		name: z.string().trim().min(1),
		base_url: z.string().trim().refine(isHttpUrl),
		api_key: z.string().optional(),
		chat: chatSettingsSchema.nullable().default(null),
		embed: embedSettingsSchema.nullable().default(null),
		rerank: rerankSettingsSchema.nullable().default(null),
	})
	.refine(
		(provider) => provider.chat !== null || provider.embed !== null || provider.rerank !== null,
	);

export type ModelProviderInput = z.infer<typeof modelProviderInputSchema>;

const chatAssignmentSchema = z
	.object({ provider_id: z.string().trim().min(1), kind: z.literal('chat') })
	.nullable()
	.default(null);
const embedAssignmentSchema = z
	.object({ provider_id: z.string().trim().min(1), kind: z.literal('embed') })
	.nullable()
	.default(null);
const rerankAssignmentSchema = z
	.object({ provider_id: z.string().trim().min(1), kind: z.literal('rerank') })
	.nullable()
	.default(null);

export const modelRolesSchema = z.object({
	REASONING: chatAssignmentSchema,
	NON_REASONING: chatAssignmentSchema,
	EMBED: embedAssignmentSchema,
	RERANK: rerankAssignmentSchema,
});

export type RoleAssignment = { provider_id: string; kind: ModelKind };
export type ModelRoles = z.infer<typeof modelRolesSchema>;

/** The PUT body. `version` is mine to set, so callers never send it. */
export const modelConfigBodySchema = z.object({
	providers: z.array(modelProviderInputSchema),
	roles: modelRolesSchema,
});

export type ModelConfigBody = z.infer<typeof modelConfigBodySchema>;

export type ModelProvider = {
	id: string;
	name: string;
	base_url: string;
	api_key: string;
	created_at: string;
	updated_at: string;
	chat: ChatSettings | null;
	embed: EmbedSettings | null;
	rerank: RerankSettings | null;
};

export type ModelConfig = {
	version: typeof MODEL_CONFIG_VERSION;
	providers: ModelProvider[];
	roles: ModelRoles;
};

/** A provider as the API returns it: the key is replaced by a hint. */
export type MaskedProvider = Omit<ModelProvider, 'api_key'> & {
	api_key_set: boolean;
	api_key_hint: string | null;
};

export type MaskedModelConfig = {
	version: typeof MODEL_CONFIG_VERSION;
	providers: MaskedProvider[];
	roles: ModelRoles;
};

export type EffectiveRoleSource = 'database' | 'environment' | 'builtin';

export type EffectiveRole = {
	source: EffectiveRoleSource;
	endpoint: string;
	model: string;
	key_set: boolean;
	provider_id: string | null;
	kind: ModelKind | string;
};

export type EffectiveModelConfig = Record<ModelRole, EffectiveRole>;

/** A probe result from `POST /api/configurations/models/test`. */
export type ProviderTestResult = {
	ok: boolean;
	latency_ms?: number;
	status?: number | null;
	dimensions?: number | null;
	error?: string | null;
};

/**
 * What the test endpoint accepts: a stored provider id, a draft merged over it,
 * or both. The backend owns the actual probe — see the router in
 * `auto_ontology/server/model_config/`.
 */
export const providerTestBodySchema = z.object({
	provider_id: z.string().trim().min(1).optional(),
	kind: z.enum(MODEL_KINDS),
	provider: z
		.object({
			base_url: z.string().trim().min(1),
			api_key: z.string().optional(),
			chat: chatSettingsSchema.nullable().optional(),
			embed: embedSettingsSchema.nullable().optional(),
			rerank: rerankSettingsSchema.nullable().optional(),
		})
		.optional(),
});

export type ProviderTestRequest = z.infer<typeof providerTestBodySchema>;

/** Error codes the API returns; the UI maps them to `Settings.models.errors`. */
export type ModelConfigErrorCode =
	| 'bodyMustBeJson'
	| 'invalidBody'
	| 'duplicateProvider'
	| 'providerNotFound'
	| 'kindMismatch'
	| 'embedDimensions';

export type ModelConfigError = { error: ModelConfigErrorCode; field?: string };

export type RoleValidationError = { code: ModelConfigErrorCode; field: string };

export const emptyModelRoles = (): ModelRoles => ({
	REASONING: null,
	NON_REASONING: null,
	EMBED: null,
	RERANK: null,
});

export const emptyModelConfig = (): ModelConfig => ({
	version: MODEL_CONFIG_VERSION,
	providers: [],
	roles: emptyModelRoles(),
});

const storedProviderSchema = z.object({
	id: z.string().min(1),
	name: z.string(),
	base_url: z.string(),
	api_key: z.string().default(''),
	created_at: z.string().optional().default(''),
	updated_at: z.string().optional().default(''),
	chat: chatSettingsSchema.nullable().default(null),
	embed: embedSettingsSchema.nullable().default(null),
	rerank: rerankSettingsSchema.nullable().default(null),
});

const storedConfigEnvelopeSchema = z.object({
	version: z.literal(MODEL_CONFIG_VERSION),
	providers: z.array(z.unknown()),
	roles: z.unknown().optional(),
});

/**
 * Read the stored row into a configuration, losing as little as possible.
 *
 * The row is written through the PUT handler, so in normal operation it parses
 * whole. This stays total anyway — the backend's reader is, and a row edited
 * by hand must not take the page down: an unusable provider is dropped, and an
 * assignment that points at a missing provider or kind is cleared. The
 * EMBED-dimension rule is deliberately *not* applied here, so a stored
 * assignment that now fails it still shows up selected rather than vanishing.
 */
export function readStoredModelConfig(value: string | null | undefined): ModelConfig {
	if (!value) return emptyModelConfig();
	let raw: unknown;
	try {
		raw = JSON.parse(value);
	} catch {
		return emptyModelConfig();
	}
	const envelope = storedConfigEnvelopeSchema.safeParse(raw);
	if (!envelope.success) return emptyModelConfig();

	const providers: ModelProvider[] = [];
	for (const candidate of envelope.data.providers) {
		const parsed = storedProviderSchema.safeParse(candidate);
		if (parsed.success) providers.push(parsed.data);
	}

	const roles = emptyModelRoles();
	const assignments = modelRolesSchema.safeParse(envelope.data.roles);
	if (assignments.success) {
		const assignmentFor = <Role extends ModelRole>(role: Role): ModelRoles[Role] => {
			const assignment = assignments.data[role];
			if (!assignment) return null;
			const provider = providers.find((candidate) => candidate.id === assignment.provider_id);
			if (!provider || !provider[assignment.kind]) return null;
			return assignment;
		};
		return {
			version: MODEL_CONFIG_VERSION,
			providers,
			roles: {
				REASONING: assignmentFor('REASONING'),
				NON_REASONING: assignmentFor('NON_REASONING'),
				EMBED: assignmentFor('EMBED'),
				RERANK: assignmentFor('RERANK'),
			},
		};
	}

	return { version: MODEL_CONFIG_VERSION, providers, roles };
}

export function maskProvider(provider: ModelProvider): MaskedProvider {
	const { api_key: apiKey, ...rest } = provider;
	const trimmedKey = apiKey.trim();
	return {
		...rest,
		api_key_set: trimmedKey.length > 0,
		api_key_hint: trimmedKey ? trimmedKey.slice(-4) : null,
	};
}

export function maskConfig(config: ModelConfig): MaskedModelConfig {
	return {
		version: config.version,
		providers: config.providers.map(maskProvider),
		roles: config.roles,
	};
}

/** Round-trip a stored provider back into a PUT input, keeping its key on the server. */
export function providerInputFromStored(
	provider: ModelProvider | MaskedProvider,
): ModelProviderInput {
	return {
		id: provider.id,
		name: provider.name,
		base_url: provider.base_url,
		chat: provider.chat,
		embed: provider.embed,
		rerank: provider.rerank,
	};
}

/**
 * Build the providers to store from the submitted inputs.
 *
 * A blank or absent `api_key` keeps the key stored for the same provider id,
 * and ids, `created_at` and `api_key` never come from the client's copy of a
 * provider it merely loaded.
 */
export function buildStoredProviders(
	inputs: ModelProviderInput[],
	stored: ModelProvider[],
	now: string,
): ModelProvider[] {
	const storedById = new Map(stored.map((provider) => [provider.id, provider]));
	return inputs.map((input) => {
		const existing = input.id ? storedById.get(input.id) : undefined;
		const apiKey = input.api_key?.trim() ?? '';
		return {
			id: input.id ?? newProviderId(),
			name: input.name,
			base_url: input.base_url,
			api_key: apiKey || existing?.api_key || '',
			created_at: existing?.created_at || now,
			updated_at: now,
			chat: input.chat,
			embed: input.embed,
			rerank: input.rerank,
		};
	});
}

const newProviderId = (): string => `p_${globalThis.crypto.randomUUID()}`;

/**
 * Check the four assignments against the providers being saved.
 *
 * Returns the first problem with the field it belongs to, so the route can
 * answer 400 with something the page can point at instead of a generic
 * failure. The EMBED rule is the one from `EMBED_DIMENSIONS`: only a provider
 * whose last probe reported that width may back embeddings.
 */
export function validateRoleAssignments(
	providers: ModelProvider[],
	roles: ModelRoles,
): RoleValidationError | null {
	for (const role of MODEL_ROLES) {
		const assignment = roles[role];
		if (!assignment) continue;
		const field = `roles.${role}`;
		const provider = providers.find((candidate) => candidate.id === assignment.provider_id);
		if (!provider) return { code: 'providerNotFound', field };
		const kind = MODEL_ROLE_KIND[role];
		if (assignment.kind !== kind || !provider[kind]) return { code: 'kindMismatch', field };
		if (role === 'EMBED' && provider.embed?.dimensions !== EMBED_DIMENSIONS) {
			return { code: 'embedDimensions', field };
		}
	}
	return null;
}
