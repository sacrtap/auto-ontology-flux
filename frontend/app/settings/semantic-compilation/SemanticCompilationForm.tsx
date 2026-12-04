// SPDX-FileCopyrightText: Copyright (c) 2024-2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { distinctValueProbingApi, semanticCompilationApi } from '@/api/settings';
import { useFormatDate } from '@/common/useFormatDate';
import { Icon, IconName } from '@/common/icons';
import { ConfirmModal } from '@/common/modal';
import { Spinner } from '@/common/Spinner';
import { Toast } from '@/common/Toast';
import { Toggle } from '@/common/Toggle';
import { ToastVariant } from '@/enums/toast';

export const SemanticCompilationForm = ({
	initialEnabled,
	initialProbingEnabled,
	hasDatabases,
}: {
	initialEnabled: boolean;
	initialProbingEnabled: boolean;
	hasDatabases: boolean;
}) => {
	const t = useTranslations('Settings.semanticCompilation');
	const formatDate = useFormatDate();
	// Seeded from the server (see page.tsx) so the correct state renders on first
	// paint; updated optimistically and rolled back if the save fails.
	const [enabled, setEnabled] = useState(initialEnabled);
	const [probingEnabled, setProbingEnabled] = useState(initialProbingEnabled);
	const [savingProbing, setSavingProbing] = useState(false);
	const [saving, setSaving] = useState(false);
	const [confirmModalOpen, setConfirmModalOpen] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [message, setMessage] = useState<string | null>(null);
	const [running, setRunning] = useState(false);
	const [lastSuccessAt, setLastSuccessAt] = useState<string | null>(null);
	const [lastFailureAt, setLastFailureAt] = useState<string | null>(null);
	useEffect(() => {
		semanticCompilationApi
			.getStatus()
			.then((result) => {
				setRunning(result.running);
				setLastSuccessAt(result.last_success_at);
				setLastFailureAt(result.last_failure_at);
			})
			.catch(() => {});
	}, []);
	// Only set when it's more recent than the last success (see history.py),
	// so a stale failure never outlives the run that fixed it.
	const failed = !running && lastFailureAt !== null;
	// Whether semantic_compilation_history has anything to report yet. A newly
	// enabled instance that hasn't finished its first pass has none of these,
	// so there's nothing meaningful to show — surfacing "ready" with a "—"
	// placeholder would be misleading.
	const hasHistory = running || lastSuccessAt !== null || lastFailureAt !== null;

	const handleToggle = async () => {
		if (saving) return;
		const next = !enabled;
		setSaving(true);
		setError(null);
		setMessage(null);
		setEnabled(next);

		try {
			const result = await semanticCompilationApi.setEnabled(next);
			setEnabled(result.enabled);
			setMessage(result.enabled ? t('enabledMessage') : t('disabledMessage'));
			if (result.enabled) {
				// Enabling triggers a run immediately (see the PUT route), so by the
				// time this resolves the ingestion service has already inserted a
				// history row and is very likely already running — refresh status
				// so the section appears now instead of only on the next page load.
				semanticCompilationApi
					.getStatus()
					.then((status) => {
						setRunning(status.running);
						setLastSuccessAt(status.last_success_at);
						setLastFailureAt(status.last_failure_at);
					})
					.catch(() => {});
			}
		} catch {
			setEnabled(!next); // roll back the optimistic update
			setError(t('updateFailed'));
		} finally {
			setSaving(false);
		}
	};

	const handleProbingToggle = async () => {
		if (savingProbing) return;
		const next = !probingEnabled;
		setSavingProbing(true);
		setError(null);
		setMessage(null);
		setProbingEnabled(next);

		try {
			const result = await distinctValueProbingApi.setEnabled(next);
			setProbingEnabled(result.enabled);
			// No run is triggered: the flag is read at the start of each run, so
			// say when it takes effect rather than implying something happened now.
			setMessage(result.enabled ? t('probingEnabledMessage') : t('probingDisabledMessage'));
		} catch {
			setProbingEnabled(!next); // roll back the optimistic update
			setError(t('probingUpdateFailed'));
		} finally {
			setSavingProbing(false);
		}
	};

	const handleReset = () => {
		setError(null);
		setConfirmModalOpen(false);
		// The ingestion service deletes in the background and answers 202, so the
		// request only starts the reset. Nothing here depends on the response, so
		// it is left unawaited and only a failure to reach the API is surfaced.
		setMessage(t('resetStarted'));
		semanticCompilationApi.reset().catch(() => {
			setMessage(null);
			setError(t('resetFailed'));
		});
	};

	return (
		<div className="h-full overflow-auto p-6">
			<div className="mx-auto max-w-xl">
				<h1 className="mb-1 text-xl font-semibold text-heading">{t('title')}</h1>
				<p className="mb-4 text-xs text-secondary">{t('description')}</p>

				{!hasDatabases && (
					<div className="mb-3 flex items-center rounded-lg border border-zinc-200 px-4 py-3 dark:border-zinc-700">
						<span className="text-sm font-semibold text-heading">
							{t('connectPrompt')}
						</span>
					</div>
				)}

				{hasDatabases && (
					<>
						{enabled && hasHistory && (
							<div className="mb-3 flex items-center justify-between rounded-lg border border-zinc-200 px-4 py-3 dark:border-zinc-700">
								<div className="flex flex-col">
									<span className="text-sm font-semibold text-heading">
										{running && t('running')}
										{!running && failed && t('failed')}
										{!running && !failed && t('ready')}
									</span>
									<span className="text-xs text-secondary">
										{failed && !running
											? t('lastAttempt', {
													date: formatDate(
														lastFailureAt as string,
														'MMM DD YYYY, HH:mm Z',
													),
												})
											: t('lastCompilation', {
													date: lastSuccessAt
														? formatDate(
																lastSuccessAt,
																'MMM DD YYYY, HH:mm Z',
															)
														: t('noDate'),
												})}
									</span>
								</div>
								{running ? (
									<span title={t('runningTitle')}>
										<Spinner className="h-4 w-4 shrink-0 text-action" />
									</span>
								) : failed ? (
									<span
										className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-error/15 text-error-text"
										title={t('failedTitle')}
									>
										<Icon name={IconName.Close} className="h-3 w-3" />
									</span>
								) : (
									<span
										className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-action-light-hover text-action"
										title={t('readyTitle')}
									>
										<Icon name={IconName.Check} className="h-3 w-3" />
									</span>
								)}
							</div>
						)}

						{!enabled && (
							<div className="mb-3 flex items-center rounded-lg border border-zinc-200 px-4 py-3 dark:border-zinc-700">
								<span className="text-sm font-semibold text-heading">
									{t('enableHint')}
								</span>
							</div>
						)}

						{/* Above the compilation toggle on purpose: this is a property of
						    how compilation runs, so it can be set before turning
						    compilation on, and stays editable afterwards. */}
						<div className="mb-3 flex items-center justify-between rounded-lg border border-zinc-200 px-4 py-3 dark:border-zinc-700">
							<div className="flex flex-col pr-4">
								<span className="text-sm font-semibold text-heading">
									{t('probingTitle')}
								</span>
								<span className="text-xs text-secondary">
									{probingEnabled ? t('probingOn') : t('probingOff')}
								</span>
							</div>
							<Toggle
								checked={probingEnabled}
								aria-label={t('probingAria')}
								disabled={savingProbing}
								onChange={handleProbingToggle}
							/>
						</div>

						<div className="flex items-center justify-between rounded-lg border border-zinc-200 px-4 py-3 dark:border-zinc-700">
							<div className="flex flex-col">
								<span className="text-sm font-semibold text-heading">
									{t('enableTitle')}
								</span>
								<span className="text-xs text-secondary">
									{enabled ? t('enabledStatus') : t('disabledStatus')}
								</span>
							</div>
							<Toggle
								checked={enabled}
								aria-label={t('enableAria')}
								disabled={saving}
								onChange={handleToggle}
							/>
						</div>

						{enabled && (
							<div className="mt-3 flex items-center justify-between rounded-lg border border-zinc-200 px-4 py-3 dark:border-zinc-700">
								<div className="flex flex-col">
									<span className="text-sm font-semibold text-heading">
										{t('resetTitle')}
									</span>
									<span className="text-xs text-secondary">
										{t('resetDescription')}
									</span>
								</div>
								<button
									type="button"
									disabled={saving}
									onClick={() => setConfirmModalOpen(true)}
									className="cursor-pointer rounded-lg border border-error px-3 py-1.5 text-sm font-semibold text-error-text transition-colors hover:bg-error-bg disabled:cursor-not-allowed disabled:opacity-50 dark:border-error-bg dark:hover:bg-error-bg"
								>
									{t('resetButton')}
								</button>
							</div>
						)}
					</>
				)}
			</div>

			<ConfirmModal
				open={confirmModalOpen}
				title={t('resetConfirmTitle')}
				message={t('resetConfirmMessage')}
				confirmLabel={t('resetButton')}
				onConfirm={handleReset}
				onCancel={() => setConfirmModalOpen(false)}
			/>

			<Toast
				open={error !== null}
				message={error ?? ''}
				variant={ToastVariant.Error}
				onClose={() => setError(null)}
			/>
			<Toast
				open={message !== null}
				message={message ?? ''}
				variant={ToastVariant.Success}
				onClose={() => setMessage(null)}
			/>
		</div>
	);
};
