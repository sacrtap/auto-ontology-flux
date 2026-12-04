// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

'use client';

import { Fragment, useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/common/Button';
import { ConfirmModal } from '@/common/modal';
import { ButtonTheme, Size } from '@/enums/button';
import {
	EMBED_DIMENSIONS,
	MODEL_KINDS,
	MODEL_ROLE_KIND,
	MODEL_ROLES,
	providerInputFromStored,
	providerTestBodySchema,
	type EffectiveModelConfig,
	type MaskedModelConfig,
	type MaskedProvider,
	type ModelKind,
	type ModelProviderInput,
	type ModelRoles,
	type ProviderTestResult,
	type RoleAssignment,
} from '@/lib/modelConfig';
import { modelConfigApi } from '@/api/settings';
import { ProviderDialog } from './ProviderDialog';
import { useModelConfigErrorMessage } from './useModelConfigErrorMessage';

type TestState = ProviderTestResult | 'loading';

const testKey = (providerId: string, kind: ModelKind) => `${providerId}:${kind}`;

const cellClassName = 'px-3 py-2 align-top text-sm text-body';
const headerClassName =
	'px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-secondary';

const TestOutcome = ({ state, kind }: { state: TestState; kind: ModelKind }) => {
	const t = useTranslations('Settings.models');
	if (state === 'loading') {
		return <span className="text-xs text-secondary">{t('providers.testing')}</span>;
	}
	if (state.ok) {
		return (
			<span className="text-xs text-green-700 dark:text-green-400">
				{kind === 'embed' && typeof state.dimensions === 'number'
					? t('providers.testOkDimensions', {
							latency: state.latency_ms ?? 0,
							status: state.status ?? 200,
							dimensions: state.dimensions,
						})
					: t('providers.testOk', {
							latency: state.latency_ms ?? 0,
							status: state.status ?? 200,
						})}
			</span>
		);
	}
	return (
		<span className="text-xs text-red-700 dark:text-red-400">
			{t('providers.testFailed', { latency: state.latency_ms ?? 0 })}
			{typeof state.status === 'number'
				? ` ${t('providers.testFailedStatus', { status: state.status })}`
				: ''}
			{state.error ? ` ${state.error}` : ''}
		</span>
	);
};

export const ModelSettingsView = () => {
	const t = useTranslations('Settings.models');
	const errorMessage = useModelConfigErrorMessage();
	const [config, setConfig] = useState<MaskedModelConfig | null>(null);
	const [effective, setEffective] = useState<EffectiveModelConfig | null>(null);
	const [effectiveFailed, setEffectiveFailed] = useState(false);
	const [draftRoles, setDraftRoles] = useState<ModelRoles | null>(null);
	const [loading, setLoading] = useState(true);
	const [loadFailed, setLoadFailed] = useState(false);
	const [savingRoles, setSavingRoles] = useState(false);
	const [statusMessage, setStatusMessage] = useState<string | null>(null);
	const [saveError, setSaveError] = useState<string | null>(null);
	const [dialogOpen, setDialogOpen] = useState(false);
	const [editingProvider, setEditingProvider] = useState<MaskedProvider | null>(null);
	const [deleteTarget, setDeleteTarget] = useState<MaskedProvider | null>(null);
	const [deleting, setDeleting] = useState(false);
	const [deleteError, setDeleteError] = useState<string | null>(null);
	const [tests, setTests] = useState<Record<string, TestState>>({});

	const refreshEffective = useCallback(async () => {
		try {
			setEffective(await modelConfigApi.effective());
			setEffectiveFailed(false);
		} catch {
			setEffective(null);
			setEffectiveFailed(true);
		}
	}, []);

	const load = useCallback(async () => {
		setLoading(true);
		setLoadFailed(false);
		try {
			const stored = await modelConfigApi.get();
			setConfig(stored);
			setDraftRoles(stored.roles);
		} catch {
			setLoadFailed(true);
		} finally {
			setLoading(false);
		}
		await refreshEffective();
	}, [refreshEffective]);

	useEffect(() => {
		// `load` writes state only after its requests resolve; the rule sees the
		// call itself as a synchronous setState. Same shape as
		// `app/settings/users/GroupsSection.tsx`.
		// eslint-disable-next-line react-hooks/set-state-in-effect -- awaited inside load
		void load();
	}, [load]);

	const roles = draftRoles ?? config?.roles ?? null;

	const assignedRoleNames = (providerId: string): string =>
		MODEL_ROLES.filter((role) => (config?.roles[role]?.provider_id ?? null) === providerId)
			.map((role) => t(`roles.${role}.label`))
			.join(', ');

	const runProviderTest = async (provider: MaskedProvider, kind: ModelKind) => {
		const body = providerTestBodySchema.safeParse({ provider_id: provider.id, kind });
		if (!body.success) return;
		const key = testKey(provider.id, kind);
		setTests((previous) => ({ ...previous, [key]: 'loading' }));
		try {
			const result = await modelConfigApi.test(body.data);
			setTests((previous) => ({ ...previous, [key]: result }));
		} catch {
			setTests((previous) => ({
				...previous,
				[key]: { ok: false, error: t('errors.testFailed') },
			}));
		}
	};

	const saveProvider = async (input: ModelProviderInput) => {
		if (!config || !roles) throw new Error('invalidBody');
		const providers = config.providers.map(providerInputFromStored);
		const index = input.id ? providers.findIndex((provider) => provider.id === input.id) : -1;
		if (index >= 0) providers[index] = input;
		else providers.push(input);
		const saved = await modelConfigApi.put({ providers, roles });
		setConfig(saved);
		setDraftRoles(saved.roles);
		setDialogOpen(false);
		setSaveError(null);
		setStatusMessage(t('providers.savedMessage'));
		await refreshEffective();
	};

	const handleDelete = async () => {
		if (!config || !roles || !deleteTarget) return;
		setDeleting(true);
		setDeleteError(null);
		const providers = config.providers
			.filter((provider) => provider.id !== deleteTarget.id)
			.map(providerInputFromStored);
		const stillAssigned = <Assignment extends RoleAssignment | null>(
			assignment: Assignment,
		): Assignment | null =>
			assignment && assignment.provider_id !== deleteTarget.id ? assignment : null;
		const cleanedRoles: ModelRoles = {
			REASONING: stillAssigned(roles.REASONING),
			NON_REASONING: stillAssigned(roles.NON_REASONING),
			EMBED: stillAssigned(roles.EMBED),
			RERANK: stillAssigned(roles.RERANK),
		};
		try {
			const saved = await modelConfigApi.put({ providers, roles: cleanedRoles });
			setConfig(saved);
			setDraftRoles(saved.roles);
			setDeleteTarget(null);
			setSaveError(null);
			setStatusMessage(t('providers.deletedMessage', { name: deleteTarget.name }));
			await refreshEffective();
		} catch (error) {
			setDeleteError(errorMessage(error));
		} finally {
			setDeleting(false);
		}
	};

	const handleSaveRoles = async () => {
		if (!config || !roles) return;
		setSavingRoles(true);
		setSaveError(null);
		setStatusMessage(null);
		try {
			const saved = await modelConfigApi.put({
				providers: config.providers.map(providerInputFromStored),
				roles,
			});
			setConfig(saved);
			setDraftRoles(saved.roles);
			setStatusMessage(t('roles.saved'));
			await refreshEffective();
		} catch (error) {
			setSaveError(errorMessage(error));
		} finally {
			setSavingRoles(false);
		}
	};

	const embedChanged =
		(config?.roles.EMBED?.provider_id ?? null) !== (roles?.EMBED?.provider_id ?? null);

	const openAddDialog = () => {
		setEditingProvider(null);
		setDialogOpen(true);
	};

	const openEditDialog = (provider: MaskedProvider) => {
		setEditingProvider(provider);
		setDialogOpen(true);
	};

	if (loading) {
		return <div className="p-6 text-sm text-secondary">{t('loading')}</div>;
	}

	if (loadFailed || !config || !roles) {
		return (
			<div className="flex flex-col items-start gap-3 p-6">
				<p className="text-sm text-red-700 dark:text-red-400">{t('loadFailed')}</p>
				<Button theme={ButtonTheme.Secondary} onClick={() => void load()}>
					{t('retry')}
				</Button>
			</div>
		);
	}

	return (
		<div className="h-full overflow-auto p-6">
			<div className="mx-auto flex max-w-5xl flex-col gap-8">
				<header>
					<h1 className="text-xl font-semibold text-heading">{t('title')}</h1>
					<p className="mt-1 text-xs text-secondary">{t('description')}</p>
				</header>

				<section className="flex flex-col gap-3">
					<div className="flex items-start justify-between gap-4">
						<div>
							<h2 className="text-sm font-semibold text-heading">
								{t('providers.title')}
							</h2>
							<p className="text-xs text-secondary">{t('providers.description')}</p>
						</div>
						<Button size={Size.SMALL} onClick={openAddDialog}>
							{t('providers.add')}
						</Button>
					</div>

					{config.providers.length === 0 ? (
						<p className="rounded-lg border border-dashed border-zinc-300 px-4 py-6 text-center text-sm text-secondary dark:border-zinc-700">
							{t('providers.empty')}
						</p>
					) : (
						<div className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-700">
							<table className="w-full border-collapse">
								<thead className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900">
									<tr>
										<th className={headerClassName}>
											{t('providers.columns.name')}
										</th>
										<th className={headerClassName}>
											{t('providers.columns.models')}
										</th>
										<th className={headerClassName}>
											{t('providers.columns.kinds')}
										</th>
										<th className={headerClassName}>
											{t('providers.columns.key')}
										</th>
										<th className={headerClassName}>
											{t('providers.columns.test')}
										</th>
										<th className={headerClassName}>
											{t('providers.columns.actions')}
										</th>
									</tr>
								</thead>
								<tbody>
									{config.providers.map((provider) => {
										const results = MODEL_KINDS.map((kind) => ({
											kind,
											state: tests[testKey(provider.id, kind)],
										})).filter((entry) => entry.state !== undefined);
										return (
											<Fragment key={provider.id}>
												<tr className="border-b border-zinc-100 last:border-b-0 dark:border-zinc-800">
													<td className={cellClassName}>
														<div className="font-medium text-heading">
															{provider.name}
														</div>
														<div className="break-all text-xs text-secondary">
															{provider.base_url}
														</div>
													</td>
													<td className={cellClassName}>
														<div className="flex flex-col gap-0.5">
															{provider.chat && (
																<span>
																	{t('providers.modelLine', {
																		kind: t('kinds.chat'),
																		model: provider.chat.model,
																	})}
																</span>
															)}
															{provider.embed && (
																<span>
																	{t('providers.modelLine', {
																		kind: t('kinds.embed'),
																		model: provider.embed.model,
																	})}
																</span>
															)}
															{provider.rerank && (
																<span>
																	{t('providers.modelLine', {
																		kind: t('kinds.rerank'),
																		model: provider.rerank
																			.model,
																	})}
																</span>
															)}
														</div>
													</td>
													<td className={cellClassName}>
														<div className="flex flex-wrap gap-1">
															{MODEL_KINDS.filter(
																(kind) => provider[kind] !== null,
															).map((kind) => (
																<span
																	key={kind}
																	className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs text-body dark:bg-zinc-800"
																>
																	{t(`kinds.${kind}`)}
																</span>
															))}
														</div>
													</td>
													<td className={cellClassName}>
														{provider.api_key_set ? (
															<span className="text-xs text-secondary">
																{t('providers.keySet', {
																	hint:
																		provider.api_key_hint ?? '',
																})}
															</span>
														) : (
															<span className="text-xs text-secondary">
																{t('providers.keyMissing')}
															</span>
														)}
													</td>
													<td className={cellClassName}>
														<div className="flex flex-col gap-1">
															{MODEL_KINDS.filter(
																(kind) => provider[kind] !== null,
															).map((kind) => (
																<Button
																	key={kind}
																	theme={ButtonTheme.Minimal}
																	size={Size.SMALL}
																	disabled={
																		tests[
																			testKey(
																				provider.id,
																				kind,
																			)
																		] === 'loading'
																	}
																	onClick={() =>
																		void runProviderTest(
																			provider,
																			kind,
																		)
																	}
																>
																	{t('providers.testKind', {
																		kind: t(`kinds.${kind}`),
																	})}
																</Button>
															))}
														</div>
													</td>
													<td className={cellClassName}>
														<div className="flex gap-1">
															<Button
																theme={ButtonTheme.Secondary}
																size={Size.SMALL}
																onClick={() =>
																	openEditDialog(provider)
																}
															>
																{t('providers.edit')}
															</Button>
															<Button
																theme={ButtonTheme.DangerSubtle}
																size={Size.SMALL}
																onClick={() => {
																	setDeleteError(null);
																	setDeleteTarget(provider);
																}}
															>
																{t('providers.delete')}
															</Button>
														</div>
													</td>
												</tr>
												{results.length > 0 && (
													<tr className="border-b border-zinc-100 last:border-b-0 dark:border-zinc-800">
														<td colSpan={6} className="px-3 pb-3">
															<div className="flex flex-col gap-1">
																{results.map(({ kind, state }) => (
																	<div
																		key={kind}
																		className="flex flex-wrap items-center gap-2"
																	>
																		<span className="text-xs font-medium text-heading">
																			{t(`kinds.${kind}`)}
																		</span>
																		{state && (
																			<TestOutcome
																				state={state}
																				kind={kind}
																			/>
																		)}
																	</div>
																))}
															</div>
														</td>
													</tr>
												)}
											</Fragment>
										);
									})}
								</tbody>
							</table>
						</div>
					)}
				</section>

				<section className="flex flex-col gap-3">
					<div>
						<h2 className="text-sm font-semibold text-heading">{t('roles.title')}</h2>
						<p className="text-xs text-secondary">{t('roles.description')}</p>
					</div>

					{embedChanged && (
						<div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200">
							{t('roles.embedWarning')}
						</div>
					)}

					<div className="flex flex-col divide-y divide-zinc-100 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-700">
						{MODEL_ROLES.map((role) => {
							const kind = MODEL_ROLE_KIND[role];
							const compatible = config.providers.filter(
								(provider) => provider[kind] !== null,
							);
							const effectiveRole = effective?.[role];
							const selected = roles[role]?.provider_id ?? '';
							return (
								<div
									key={role}
									className="grid grid-cols-1 gap-3 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
								>
									<div>
										<div className="text-sm font-semibold text-heading">
											{t(`roles.${role}.label`)}
										</div>
										<div className="text-xs text-secondary">
											{t(`roles.${role}.description`)}
										</div>
									</div>
									<div className="flex flex-col gap-1.5">
										<select
											aria-label={t(`roles.${role}.label`)}
											className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-sm text-heading outline-none focus:border-action dark:border-zinc-600 dark:bg-zinc-900"
											value={selected}
											onChange={(event) => {
												const providerId = event.target.value;
												setStatusMessage(null);
												setDraftRoles({
													...roles,
													[role]: providerId
														? { provider_id: providerId, kind }
														: null,
												});
											}}
										>
											<option value="">
												{t('roles.environmentDefault')}
											</option>
											{compatible.map((provider) => {
												const model = provider[kind]?.model ?? '';
												const tooNarrow =
													role === 'EMBED' &&
													provider.embed?.dimensions !== EMBED_DIMENSIONS;
												return (
													<option
														key={provider.id}
														value={provider.id}
														disabled={tooNarrow}
													>
														{tooNarrow
															? t('roles.dimensionsMismatchOption', {
																	name: provider.name,
																	model,
																	dimensions: EMBED_DIMENSIONS,
																})
															: t('roles.providerOption', {
																	name: provider.name,
																	model,
																})}
													</option>
												);
											})}
										</select>
										{effectiveFailed ? (
											<span className="text-xs text-secondary">
												{t('roles.sourceUnavailable')}
											</span>
										) : effectiveRole ? (
											<div className="flex flex-wrap items-center gap-2 text-xs text-secondary">
												<span className="rounded-full bg-zinc-100 px-2 py-0.5 font-medium text-body dark:bg-zinc-800">
													{t(`roles.source.${effectiveRole.source}`)}
												</span>
												{effectiveRole.endpoint ? (
													<span>
														{t('roles.effectiveLine', {
															endpoint: effectiveRole.endpoint,
															model: effectiveRole.model,
														})}
													</span>
												) : (
													<span>{t('roles.notConfigured')}</span>
												)}
											</div>
										) : null}
									</div>
								</div>
							);
						})}
					</div>

					<div className="flex items-center gap-3">
						<Button
							disabled={savingRoles || !draftRoles}
							loading={savingRoles}
							onClick={() => void handleSaveRoles()}
						>
							{savingRoles ? t('roles.saving') : t('roles.save')}
						</Button>
						{statusMessage && (
							<span className="text-xs text-green-700 dark:text-green-400">
								{statusMessage}
							</span>
						)}
						{saveError && (
							<span className="text-xs text-red-700 dark:text-red-400">
								{saveError}
							</span>
						)}
					</div>
				</section>
			</div>

			{dialogOpen && (
				<ProviderDialog
					provider={editingProvider}
					embedProviderId={config.roles.EMBED?.provider_id ?? null}
					onClose={() => setDialogOpen(false)}
					onSave={saveProvider}
				/>
			)}

			<ConfirmModal
				open={deleteTarget !== null}
				title={t('providers.deleteTitle')}
				message={
					deleteTarget
						? (() => {
								const assigned = assignedRoleNames(deleteTarget.id);
								return assigned
									? t('providers.deleteAssignedMessage', {
											name: deleteTarget.name,
											roles: assigned,
										})
									: t('providers.deleteMessage', { name: deleteTarget.name });
							})()
						: null
				}
				confirmLabel={t('providers.delete')}
				onConfirm={() => void handleDelete()}
				onCancel={() => setDeleteTarget(null)}
				confirming={deleting}
				error={deleteError}
			/>
		</div>
	);
};
