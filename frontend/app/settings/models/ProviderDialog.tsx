// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

'use client';

import { useState, type ChangeEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/common/Button';
import { Modal } from '@/common/modal';
import { ButtonTheme, Size } from '@/enums/button';
import {
	CHAT_API_STYLES,
	CHAT_DEFAULT_TIMEOUT_S,
	EMBED_DEFAULT_BATCH_SIZE,
	EMBED_DEFAULT_MAX_CONCURRENT,
	EMBED_DEFAULT_TIMEOUT_S,
	EMBED_DIMENSIONS,
	RERANK_DEFAULT_TIMEOUT_S,
	modelProviderInputSchema,
	providerTestBodySchema,
	type ChatSettings,
	type EmbedSettings,
	type MaskedProvider,
	type ModelKind,
	type ModelProviderInput,
	type ProviderTestResult,
	type RerankSettings,
} from '@/lib/modelConfig';
import { modelConfigApi } from '@/api/settings';
import { useModelConfigErrorMessage } from './useModelConfigErrorMessage';

type TestState = ProviderTestResult | 'loading';

type ProviderDialogProps = {
	/** The provider being edited, or `null` to add one. */
	provider: MaskedProvider | null;
	/** Provider currently backing the EMBED role, whose embed block is locked. */
	embedProviderId: string | null;
	onClose: () => void;
	onSave: (input: ModelProviderInput) => Promise<void>;
};

const emptyChat = (): ChatSettings => ({
	model: '',
	api_style: null,
	temperature: null,
	max_tokens: null,
	timeout_s: null,
});

const emptyEmbed = (): EmbedSettings => ({
	model: '',
	dimensions: null,
	batch_size: null,
	max_concurrent: null,
	timeout_s: null,
});

const emptyRerank = (): RerankSettings => ({
	url: '',
	model: '',
	timeout_s: null,
});

const inputClassName =
	'w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-sm text-heading ' +
	'outline-none focus:border-action dark:border-zinc-600 dark:bg-zinc-900';

const TextField = ({
	id,
	label,
	value,
	placeholder,
	onChange,
}: {
	id: string;
	label: string;
	value: string;
	placeholder: string;
	onChange: (value: string) => void;
}) => (
	<label htmlFor={id} className="flex flex-col gap-1">
		<span className="text-xs font-medium text-secondary">{label}</span>
		<input
			id={id}
			type="text"
			className={inputClassName}
			value={value}
			placeholder={placeholder}
			onChange={(event) => onChange(event.target.value)}
		/>
	</label>
);

const NumberField = ({
	id,
	label,
	value,
	placeholder,
	min,
	onChange,
}: {
	id: string;
	label: string;
	value: number | null;
	placeholder: string;
	min?: number;
	onChange: (value: number | null) => void;
}) => (
	<label htmlFor={id} className="flex flex-col gap-1">
		<span className="text-xs font-medium text-secondary">{label}</span>
		<input
			id={id}
			type="number"
			min={min}
			className={inputClassName}
			value={value ?? ''}
			placeholder={placeholder}
			onChange={(event: ChangeEvent<HTMLInputElement>) =>
				onChange(event.target.value === '' ? null : Number(event.target.value))
			}
		/>
	</label>
);

export const ProviderDialog = ({
	provider,
	embedProviderId,
	onClose,
	onSave,
}: ProviderDialogProps) => {
	const t = useTranslations('Settings.models');
	const errorMessage = useModelConfigErrorMessage();
	// The parent mounts this component only while the dialog is open, so the
	// provider it is given seeds the draft once — no effect, and no way for a
	// closed dialog's draft to leak into the next one.
	const [name, setName] = useState(provider?.name ?? '');
	const [baseUrl, setBaseUrl] = useState(provider?.base_url ?? '');
	const [apiKey, setApiKey] = useState('');
	const [chat, setChat] = useState<ChatSettings | null>(provider?.chat ?? null);
	const [embed, setEmbed] = useState<EmbedSettings | null>(provider?.embed ?? null);
	const [rerank, setRerank] = useState<RerankSettings | null>(provider?.rerank ?? null);
	const [tests, setTests] = useState<Partial<Record<ModelKind, TestState>>>({});
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);

	// The embed block cannot be removed while EMBED points at this provider:
	// the role would be left pointing at a provider with no embed settings.
	const embedLocked = provider !== null && provider.id === embedProviderId;
	const embedDimensions = embed?.dimensions ?? null;

	const toggleKind = (kind: ModelKind, enabled: boolean) => {
		if (kind === 'chat') setChat(enabled ? (chat ?? emptyChat()) : null);
		if (kind === 'embed') {
			if (embedLocked) return;
			setEmbed(enabled ? (embed ?? emptyEmbed()) : null);
		}
		if (kind === 'rerank') setRerank(enabled ? (rerank ?? emptyRerank()) : null);
	};

	const runTest = async (kind: ModelKind) => {
		const body = providerTestBodySchema.safeParse({
			provider_id: provider?.id,
			kind,
			provider: {
				base_url: baseUrl.trim(),
				api_key: apiKey.trim() || undefined,
				...(chat ? { chat } : {}),
				...(embed ? { embed } : {}),
				...(rerank ? { rerank } : {}),
			},
		});
		if (!body.success) {
			setTests((previous) => ({ ...previous, [kind]: { ok: false, error: t('invalid') } }));
			return;
		}

		setTests((previous) => ({ ...previous, [kind]: 'loading' }));
		try {
			const result = await modelConfigApi.test(body.data);
			setTests((previous) => ({ ...previous, [kind]: result }));
			// Record the width the probe saw: it is what the EMBED guard reads,
			// and the only way a provider becomes assignable to embeddings.
			if (kind === 'embed' && result.ok && typeof result.dimensions === 'number') {
				setEmbed((previous) =>
					previous ? { ...previous, dimensions: result.dimensions ?? null } : previous,
				);
			}
		} catch {
			setTests((previous) => ({
				...previous,
				[kind]: { ok: false, error: t('dialog.testUnreachable') },
			}));
		}
	};

	const handleSave = async () => {
		const parsed = modelProviderInputSchema.safeParse({
			id: provider?.id,
			name,
			base_url: baseUrl,
			api_key: apiKey.trim() || undefined,
			chat,
			embed,
			rerank,
		});
		if (!parsed.success) {
			setError(t('dialog.invalid'));
			return;
		}
		if (embedLocked && embedDimensions !== EMBED_DIMENSIONS) {
			setError(t('errors.embedDimensions', { dimensions: EMBED_DIMENSIONS }));
			return;
		}

		setSaving(true);
		setError(null);
		try {
			await onSave(parsed.data);
		} catch (saveError) {
			setError(errorMessage(saveError));
		} finally {
			setSaving(false);
		}
	};

	const renderTestResult = (kind: ModelKind) => {
		const result = tests[kind];
		if (!result) return null;
		if (result === 'loading') {
			return <p className="text-xs text-secondary">{t('dialog.testing')}</p>;
		}
		if (result.ok) {
			return (
				<p className="text-xs text-green-700 dark:text-green-400">
					{kind === 'embed' && typeof result.dimensions === 'number'
						? t('dialog.testOkDimensions', {
								latency: result.latency_ms ?? 0,
								status: result.status ?? 200,
								dimensions: result.dimensions,
							})
						: t('dialog.testOk', {
								latency: result.latency_ms ?? 0,
								status: result.status ?? 200,
							})}
				</p>
			);
		}
		return (
			<p className="text-xs text-red-700 dark:text-red-400">
				{t('dialog.testFailed', { latency: result.latency_ms ?? 0 })}
				{typeof result.status === 'number'
					? ` ${t('dialog.testFailedStatus', { status: result.status })}`
					: ''}
				{result.error ? ` ${result.error}` : ''}
			</p>
		);
	};

	const kindToggle = (kind: ModelKind, checked: boolean, locked: boolean) => (
		<label className="flex items-center gap-2 text-sm text-heading">
			<input
				type="checkbox"
				checked={checked}
				disabled={locked}
				onChange={(event) => toggleKind(kind, event.target.checked)}
			/>
			<span>{t(`dialog.${kind}.title`)}</span>
		</label>
	);

	return (
		<Modal open onClose={onClose} className="w-full max-w-2xl">
			<div className="flex max-h-[85vh] flex-col">
				<div className="border-b border-zinc-200 px-5 py-4 dark:border-zinc-700">
					<h2 className="text-lg font-semibold text-heading">
						{provider ? t('dialog.editTitle') : t('dialog.addTitle')}
					</h2>
				</div>

				<div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 py-4">
					<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
						<TextField
							id="model-provider-name"
							label={t('dialog.name')}
							value={name}
							placeholder={t('dialog.namePlaceholder')}
							onChange={setName}
						/>
						<TextField
							id="model-provider-base-url"
							label={t('dialog.baseUrl')}
							value={baseUrl}
							placeholder={t('dialog.baseUrlPlaceholder')}
							onChange={setBaseUrl}
						/>
					</div>

					<TextField
						id="model-provider-api-key"
						label={t('dialog.apiKey')}
						value={apiKey}
						placeholder={
							provider?.api_key_set
								? t('dialog.apiKeyKeepPlaceholder')
								: t('dialog.apiKeyPlaceholder')
						}
						onChange={setApiKey}
					/>
					<p className="-mt-3 text-xs text-secondary">
						{provider?.api_key_set && provider.api_key_hint
							? t('dialog.apiKeyStored', { hint: provider.api_key_hint })
							: t('dialog.apiKeyHint')}
					</p>

					<div className="flex flex-col gap-2">
						<span className="text-sm font-semibold text-heading">
							{t('dialog.kinds')}
						</span>
						<p className="text-xs text-secondary">{t('dialog.kindsHint')}</p>
						<div className="flex flex-wrap gap-4">
							{kindToggle('chat', chat !== null, false)}
							{kindToggle('embed', embed !== null, embedLocked)}
							{kindToggle('rerank', rerank !== null, false)}
						</div>
					</div>

					{chat && (
						<fieldset className="flex flex-col gap-3 rounded-lg border border-zinc-200 p-4 dark:border-zinc-700">
							<legend className="px-1 text-sm font-semibold text-heading">
								{t('dialog.chat.title')}
							</legend>
							<TextField
								id="model-provider-chat-model"
								label={t('dialog.chat.model')}
								value={chat.model}
								placeholder={t('dialog.chat.modelPlaceholder')}
								onChange={(value) => setChat({ ...chat, model: value })}
							/>
							<label
								htmlFor="model-provider-chat-api-style"
								className="flex flex-col gap-1"
							>
								<span className="text-xs font-medium text-secondary">
									{t('dialog.chat.apiStyle')}
								</span>
								<select
									id="model-provider-chat-api-style"
									className={inputClassName}
									value={chat.api_style ?? ''}
									onChange={(event) =>
										setChat({
											...chat,
											api_style: (event.target.value ||
												null) as ChatSettings['api_style'],
										})
									}
								>
									<option value="">{t('dialog.chat.apiStyleInferred')}</option>
									{CHAT_API_STYLES.map((style) => (
										<option key={style} value={style}>
											{t(`dialog.chat.apiStyle_${style}`)}
										</option>
									))}
								</select>
							</label>
							<div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
								<NumberField
									id="model-provider-chat-temperature"
									label={t('dialog.chat.temperature')}
									value={chat.temperature}
									placeholder={t('dialog.defaultCallSite')}
									min={0}
									onChange={(value) => setChat({ ...chat, temperature: value })}
								/>
								<NumberField
									id="model-provider-chat-max-tokens"
									label={t('dialog.chat.maxTokens')}
									value={chat.max_tokens}
									placeholder={t('dialog.defaultCallSite')}
									min={1}
									onChange={(value) => setChat({ ...chat, max_tokens: value })}
								/>
								<NumberField
									id="model-provider-chat-timeout"
									label={t('dialog.chat.timeout')}
									value={chat.timeout_s}
									placeholder={t('dialog.defaultValue', {
										value: CHAT_DEFAULT_TIMEOUT_S,
									})}
									min={1}
									onChange={(value) => setChat({ ...chat, timeout_s: value })}
								/>
							</div>
							<div className="flex items-center gap-3">
								<Button
									theme={ButtonTheme.Secondary}
									size={Size.SMALL}
									disabled={tests.chat === 'loading'}
									onClick={() => void runTest('chat')}
								>
									{t('dialog.test')}
								</Button>
								{renderTestResult('chat')}
							</div>
						</fieldset>
					)}

					{embed && (
						<fieldset className="flex flex-col gap-3 rounded-lg border border-zinc-200 p-4 dark:border-zinc-700">
							<legend className="px-1 text-sm font-semibold text-heading">
								{t('dialog.embed.title')}
							</legend>
							<TextField
								id="model-provider-embed-model"
								label={t('dialog.embed.model')}
								value={embed.model}
								placeholder={t('dialog.embed.modelPlaceholder')}
								onChange={(value) =>
									setEmbed({
										...embed,
										model: value,
										// A previous probe's width says nothing about a
										// different model, so the EMBED guard needs a new one.
										dimensions: value === embed.model ? embed.dimensions : null,
									})
								}
							/>
							<p className="text-xs text-secondary">
								{t('dialog.embed.dimensions')}{' '}
								{embedDimensions === null
									? t('dialog.embed.dimensionsUnknown')
									: t('dialog.embed.dimensionsValue', {
											value: embedDimensions,
											required: EMBED_DIMENSIONS,
										})}
							</p>
							<div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
								<NumberField
									id="model-provider-embed-batch-size"
									label={t('dialog.embed.batchSize')}
									value={embed.batch_size}
									placeholder={t('dialog.defaultValue', {
										value: EMBED_DEFAULT_BATCH_SIZE,
									})}
									min={1}
									onChange={(value) => setEmbed({ ...embed, batch_size: value })}
								/>
								<NumberField
									id="model-provider-embed-max-concurrent"
									label={t('dialog.embed.maxConcurrent')}
									value={embed.max_concurrent}
									placeholder={t('dialog.defaultValue', {
										value: EMBED_DEFAULT_MAX_CONCURRENT,
									})}
									min={1}
									onChange={(value) =>
										setEmbed({ ...embed, max_concurrent: value })
									}
								/>
								<NumberField
									id="model-provider-embed-timeout"
									label={t('dialog.embed.timeout')}
									value={embed.timeout_s}
									placeholder={t('dialog.defaultValue', {
										value: EMBED_DEFAULT_TIMEOUT_S,
									})}
									min={1}
									onChange={(value) => setEmbed({ ...embed, timeout_s: value })}
								/>
							</div>
							<div className="flex items-center gap-3">
								<Button
									theme={ButtonTheme.Secondary}
									size={Size.SMALL}
									disabled={tests.embed === 'loading'}
									onClick={() => void runTest('embed')}
								>
									{t('dialog.test')}
								</Button>
								{renderTestResult('embed')}
							</div>
						</fieldset>
					)}

					{rerank && (
						<fieldset className="flex flex-col gap-3 rounded-lg border border-zinc-200 p-4 dark:border-zinc-700">
							<legend className="px-1 text-sm font-semibold text-heading">
								{t('dialog.rerank.title')}
							</legend>
							<TextField
								id="model-provider-rerank-url"
								label={t('dialog.rerank.url')}
								value={rerank.url}
								placeholder={t('dialog.rerank.urlPlaceholder')}
								onChange={(value) => setRerank({ ...rerank, url: value })}
							/>
							<TextField
								id="model-provider-rerank-model"
								label={t('dialog.rerank.model')}
								value={rerank.model}
								placeholder={t('dialog.rerank.modelPlaceholder')}
								onChange={(value) => setRerank({ ...rerank, model: value })}
							/>
							<div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
								<NumberField
									id="model-provider-rerank-timeout"
									label={t('dialog.rerank.timeout')}
									value={rerank.timeout_s}
									placeholder={t('dialog.defaultValue', {
										value: RERANK_DEFAULT_TIMEOUT_S,
									})}
									min={1}
									onChange={(value) => setRerank({ ...rerank, timeout_s: value })}
								/>
							</div>
							<div className="flex items-center gap-3">
								<Button
									theme={ButtonTheme.Secondary}
									size={Size.SMALL}
									disabled={tests.rerank === 'loading'}
									onClick={() => void runTest('rerank')}
								>
									{t('dialog.test')}
								</Button>
								{renderTestResult('rerank')}
							</div>
						</fieldset>
					)}

					{embedLocked && (
						<p className="text-xs text-amber-700 dark:text-amber-400">
							{t('dialog.embedLocked')}
						</p>
					)}

					{error && <p className="text-sm text-red-700 dark:text-red-400">{error}</p>}
				</div>

				<div className="flex justify-end gap-2 border-t border-zinc-200 px-5 py-3 dark:border-zinc-700">
					<Button theme={ButtonTheme.Secondary} onClick={onClose} disabled={saving}>
						{t('dialog.cancel')}
					</Button>
					<Button onClick={() => void handleSave()} loading={saving}>
						{saving ? t('dialog.saving') : t('dialog.save')}
					</Button>
				</div>
			</div>
		</Modal>
	);
};
