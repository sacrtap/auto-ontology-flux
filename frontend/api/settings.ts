// SPDX-FileCopyrightText: Copyright (c) 2024-2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { requests } from './requests';
import type { ResponseWithError } from './types';
import type {
	EffectiveModelConfig,
	MaskedModelConfig,
	ModelConfigBody,
	ProviderTestRequest,
	ProviderTestResult,
} from '@/lib/modelConfig';

export type Prompt = {
	id: string;
	content: string;
};

export type Acronym = {
	id: string;
	name: string;
	description: string;
	created_at: string;
	updated_at: string;
};

async function json<T>(input: RequestInfo, init?: RequestInit): Promise<T> {
	const res = await fetch(input, init);
	if (!res.ok) throw new Error(`API ${res.status}: ${res.statusText}`);
	return res.json() as Promise<T>;
}

export const promptsApi = {
	get: () => json<Prompt[]>('/api/custom-prompts'),

	create: (data: { content?: string } = {}) =>
		json<Prompt>('/api/custom-prompts', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(data),
		}),

	update: (id: string, data: { content?: string }) =>
		json<Prompt>(`/api/custom-prompts/${id}`, {
			method: 'PATCH',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(data),
		}),

	delete: (id: string) => fetch(`/api/custom-prompts/${id}`, { method: 'DELETE' }),
};

export const acronymsApi = {
	get: () => json<Acronym[]>('/api/acronyms'),

	checkName: (name: string) => json<{ exists: boolean }>(`/api/acronyms?name=${name}`),

	create: (data: { name: string; description?: string }) =>
		json<Acronym>('/api/acronyms', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(data),
		}),

	update: (id: string, data: { name?: string; description?: string }) =>
		json<Acronym>(`/api/acronyms/${id}`, {
			method: 'PATCH',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(data),
		}),

	delete: (id: string) => fetch(`/api/acronyms/${id}`, { method: 'DELETE' }),
};

export const semanticCompilationApi = {
	get: () => json<{ enabled: boolean }>('/api/configurations/semantic-compilation'),

	getStatus: () =>
		json<{
			calculated: boolean;
			running: boolean;
			last_success_at: string | null;
			last_failure_at: string | null;
		}>('/api/semantic-compilation/status'),

	setEnabled: (enabled: boolean) =>
		json<{ enabled: boolean }>('/api/configurations/semantic-compilation', {
			method: 'PUT',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ enabled }),
		}),

	reset: () => json<{ status: string }>('/api/semantic-compilation/reset', { method: 'POST' }),
};

export const distinctValueProbingApi = {
	get: () => json<{ enabled: boolean }>('/api/configurations/distinct-value-probing'),

	setEnabled: (enabled: boolean) =>
		json<{ enabled: boolean }>('/api/configurations/distinct-value-probing', {
			method: 'PUT',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ enabled }),
		}),
};

export const piiDetectionApi = {
	get: () => json<{ enabled: boolean }>('/api/configurations/pii-detection'),

	setEnabled: (enabled: boolean) =>
		json<{ enabled: boolean }>('/api/configurations/pii-detection', {
			method: 'PUT',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ enabled }),
		}),
};

// Instance-wide "Visualize SQL Results" toggle (Settings > Agent Settings).
export const visualizationApi = {
	get: (): Promise<ResponseWithError<{ enabled: boolean }>> =>
		requests.get('configurations/visualization'),

	setEnabled: (enabled: boolean): Promise<ResponseWithError<{ enabled: boolean }>> =>
		requests.put('configurations/visualization', { enabled }),
};

// Instance-wide timeout for SQL the text-to-SQL agent runs (Settings > Agent Settings).
export const sqlQueryTimeoutApi = {
	get: (): Promise<ResponseWithError<{ seconds: number }>> =>
		requests.get('configurations/sql-query-timeout'),

	set: (seconds: number): Promise<ResponseWithError<{ seconds: number }>> =>
		requests.put('configurations/sql-query-timeout', { seconds }),
};

/** A settings route that answers a machine-readable `error` code on failure. */
async function jsonWithError<T>(input: RequestInfo, init?: RequestInit): Promise<T> {
	const res = await fetch(input, init);
	const body: unknown = await res.json().catch(() => null);
	if (!res.ok) {
		const code =
			body !== null && typeof body === 'object' && 'error' in body
				? (body as { error?: unknown }).error
				: undefined;
		throw new Error(typeof code === 'string' ? code : `HTTP ${res.status}`);
	}
	return body as T;
}

// Settings > Model Configuration. The stored document is read and written
// through the Next.js route (Prisma owns the row); the probe and the effective
// view are relayed to the Python resolver so the page cannot disagree with what
// the services actually use.
export const modelConfigApi = {
	get: (): Promise<MaskedModelConfig> =>
		jsonWithError<MaskedModelConfig>('/api/configurations/models', {
			headers: { Accept: 'application/json' },
			cache: 'no-store',
		}),

	put: (body: ModelConfigBody): Promise<MaskedModelConfig> =>
		jsonWithError<MaskedModelConfig>('/api/configurations/models', {
			method: 'PUT',
			headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
			body: JSON.stringify(body),
		}),

	effective: (): Promise<EffectiveModelConfig> =>
		jsonWithError<EffectiveModelConfig>('/api/configurations/models/effective', {
			headers: { Accept: 'application/json' },
			cache: 'no-store',
		}),

	test: (body: ProviderTestRequest): Promise<ProviderTestResult> =>
		jsonWithError<ProviderTestResult>('/api/configurations/models/test', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
			body: JSON.stringify(body),
		}),
};
