// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { NextResponse } from 'next/server';
import { getPrisma } from '@/lib/prisma';
import { withPermission } from '@/auth/with-auth';
import {
	MODEL_CONFIG_KEY,
	MODEL_CONFIG_VERSION,
	buildStoredProviders,
	maskConfig,
	readStoredModelConfig,
	validateRoleAssignments,
	type ModelConfig,
	type ModelConfigErrorCode,
} from '@/lib/modelConfig';
import { modelConfigBody } from './openapi';

// Key/value stored in the `configurations` table. The Python resolver
// (`auto_ontology/infra/model_settings.py`) reads this same key, caches it for
// five seconds and applies it ahead of the environment variables — so a save
// here takes effect without a restart, and this writer is the only one.

// A rejection names the field it is about so the page can point at it; the
// `error` is a code the UI localizes, never a sentence. See
// `ModelConfigErrorCode` for the vocabulary.
const invalid = (error: ModelConfigErrorCode, field?: string) =>
	NextResponse.json(field ? { error, field } : { error }, { status: 400 });

// Report the stored providers (keys masked) and role assignments.
export const GET = withPermission({ modelConfig: ['read'] })(async () => {
	const row = await getPrisma().configuration.findUnique({ where: { key: MODEL_CONFIG_KEY } });
	return NextResponse.json(maskConfig(readStoredModelConfig(row?.value)));
});

// Store the whole model configuration (admin-only).
//
// The client can never resurrect a key: it holds none, and `buildStoredProviders`
// keeps the stored key for every provider whose input omits or blanks
// `api_key`. Validation is total before anything is written — a roles entry
// pointing at a provider (or kind) that is not in the same payload is refused,
// as is an EMBED assignment whose provider never reported 2048 dimensions,
// because pgvector columns are that wide and ingest would fail later instead.
export const PUT = withPermission({ modelConfig: ['manage'] })(async (req) => {
	let raw: unknown;
	try {
		raw = await req.json();
	} catch {
		return invalid('bodyMustBeJson');
	}

	const parsed = modelConfigBody.safeParse(raw);
	if (!parsed.success) {
		const [issue] = parsed.error.issues;
		return invalid('invalidBody', issue?.path.join('.'));
	}

	const prisma = getPrisma();
	const row = await prisma.configuration.findUnique({ where: { key: MODEL_CONFIG_KEY } });
	const stored = readStoredModelConfig(row?.value);
	const providers = buildStoredProviders(
		parsed.data.providers,
		stored.providers,
		new Date().toISOString(),
	);
	if (new Set(providers.map((provider) => provider.id)).size !== providers.length) {
		return invalid('duplicateProvider');
	}

	const roleError = validateRoleAssignments(providers, parsed.data.roles);
	if (roleError) return invalid(roleError.code, roleError.field);

	const config: ModelConfig = {
		version: MODEL_CONFIG_VERSION,
		providers,
		roles: parsed.data.roles,
	};
	const value = JSON.stringify(config);

	await prisma.configuration.upsert({
		where: { key: MODEL_CONFIG_KEY },
		create: { key: MODEL_CONFIG_KEY, value },
		update: { value },
	});

	return NextResponse.json(maskConfig(config));
});
