// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/common/Button';
import { CopyButton } from '@/common/Button';
import { Icon, IconName } from '@/common/icons';
import { ButtonTheme, Size } from '@/enums/button';
import { buildKeyedMcpUrl } from '@/lib/mcp';
import { buildMcpSnippets, type McpClientId, type McpCredentialMode } from '@/lib/mcpSnippets';

const tabClass = (selected: boolean) =>
	selected
		? 'inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-action px-2.5 py-1.5 text-sm font-semibold text-light'
		: 'inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-surface-default px-2.5 py-1.5 text-sm font-semibold text-body shadow-sm ring-1 ring-zinc-200 hover:bg-action-light-hover hover:text-action-fill dark:bg-zinc-800 dark:ring-zinc-700 dark:hover:bg-action-light-hover';

/** What `/api/mcp/key` returns for a key that already exists. */
type McpKeySummary = {
	id: string;
	start: string | null;
	created_at: string;
	last_request: string | null;
};

type KeyState =
	| { status: 'loading' }
	| { status: 'error' }
	| { status: 'ready'; key: McpKeySummary | null };

export type McpIntegrationViewProps = {
	/** The URL clients dial, `{origin}/mcp`. */
	endpoint: string;
	/** False when the endpoint came from the built-in default, not from config. */
	configured: boolean;
};

const formatDate = (iso: string | null): string =>
	iso
		? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
		: '—';

export const McpIntegrationView = ({ endpoint, configured }: McpIntegrationViewProps) => {
	const t = useTranslations('Settings.mcp');
	const [state, setState] = useState<KeyState>({ status: 'loading' });
	// The plaintext key, which exists in this component only between minting and
	// the next page load: the server keeps a hash. Everything that copies a
	// credential is gated on it.
	const [token, setToken] = useState<string | null>(null);
	const [mode, setMode] = useState<McpCredentialMode>('oauth');
	const [busy, setBusy] = useState(false);
	const [actionError, setActionError] = useState(false);

	const snippets = buildMcpSnippets(endpoint, { token, mode });
	const [selected, setSelected] = useState<McpClientId>('cursor');
	const snippet = snippets.find((entry) => entry.id === selected) ?? snippets[0];
	const key = state.status === 'ready' ? state.key : null;

	// Read once on mount. State starts as `loading`, so the fetch only reports
	// its outcome; a late response after unmount is dropped rather than logged.
	useEffect(() => {
		let cancelled = false;
		const load = async () => {
			try {
				const response = await fetch('/api/mcp/key', { cache: 'no-store' });
				if (!response.ok) throw new Error(`HTTP ${response.status}`);
				const body = (await response.json()) as { key: McpKeySummary | null };
				if (!cancelled) setState({ status: 'ready', key: body.key });
			} catch {
				if (!cancelled) setState({ status: 'error' });
			}
		};
		void load();
		return () => {
			cancelled = true;
		};
	}, []);

	const mint = useCallback(async () => {
		if (key && !window.confirm(t('key.regenerateConfirm'))) return;
		setBusy(true);
		setActionError(false);
		try {
			const response = await fetch('/api/mcp/key', { method: 'POST' });
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			const body = (await response.json()) as { key: McpKeySummary; token: string };
			// The URL form is what most clients make easiest to paste, and it is
			// only correct with the key that was just minted; showing it is the
			// reason someone pressed generate.
			setToken(body.token);
			setMode('url');
			setState({ status: 'ready', key: body.key });
		} catch {
			setActionError(true);
		} finally {
			setBusy(false);
		}
	}, [key, t]);

	const revoke = useCallback(async () => {
		if (!window.confirm(t('key.revokeConfirm'))) return;
		setBusy(true);
		setActionError(false);
		try {
			const response = await fetch('/api/mcp/key', { method: 'DELETE' });
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			setToken(null);
			setState({ status: 'ready', key: null });
		} catch {
			setActionError(true);
		} finally {
			setBusy(false);
		}
	}, [t]);

	return (
		<main className="min-h-0 min-w-0 flex-1 overflow-y-auto bg-[linear-gradient(180deg,rgba(255,255,255,1)_0%,rgba(250,250,250,0.6)_100%)] px-7 py-6 sm:px-10 sm:py-7 dark:bg-[linear-gradient(180deg,rgba(9,9,11,1)_0%,rgba(24,24,27,0.5)_100%)]">
			<div className="w-full max-w-3xl space-y-5">
				<div className="min-w-0">
					<h1 className="text-base font-semibold text-heading">{t('title')}</h1>
					<p className="mt-1 text-xs text-secondary">{t('description')}</p>
				</div>

				<div className="rounded-lg border border-zinc-200 bg-surface-default p-4 dark:border-zinc-700 dark:bg-zinc-900">
					<h2 className="text-sm font-semibold text-heading">{t('endpointTitle')}</h2>
					<p className="mt-1 text-xs text-secondary">{t('endpointDescription')}</p>
					<div className="group mt-3 flex items-center gap-2 rounded-md bg-zinc-900 px-3 py-2 dark:bg-zinc-950">
						<code className="min-w-0 flex-1 truncate font-mono text-xs text-light">
							{endpoint}
						</code>
						<CopyButton text={endpoint} className="opacity-100" />
					</div>

					{!configured ? (
						<p className="mt-3 flex items-start gap-2 text-xs text-warning-text">
							<Icon
								name={IconName.Lightning}
								className="mt-px h-3.5 w-3.5 shrink-0"
							/>
							<span>{t('defaultWarning')}</span>
						</p>
					) : null}
				</div>

				<div className="rounded-lg border border-zinc-200 bg-surface-default p-4 dark:border-zinc-700 dark:bg-zinc-900">
					<div className="flex flex-wrap items-start justify-between gap-3">
						<div className="min-w-0">
							<h2 className="flex items-center gap-1.5 text-sm font-semibold text-heading">
								<Icon name={IconName.Key} className="h-3.5 w-3.5" />
								{t('key.title')}
							</h2>
							<p className="mt-1 text-xs text-secondary">{t('key.description')}</p>
						</div>
						{state.status === 'ready' && key ? (
							<div className="flex shrink-0 gap-2">
								<Button
									theme={ButtonTheme.Secondary}
									size={Size.SMALL}
									loading={busy}
									onClick={() => void mint()}
								>
									{t('key.regenerate')}
								</Button>
								<Button
									theme={ButtonTheme.DangerOutline}
									size={Size.SMALL}
									disabled={busy}
									onClick={() => void revoke()}
								>
									{t('key.revoke')}
								</Button>
							</div>
						) : null}
					</div>

					{state.status === 'loading' ? (
						<p className="mt-3 text-xs text-secondary">{t('key.loading')}</p>
					) : state.status === 'error' ? (
						<p className="mt-3 text-xs text-error-text">{t('key.loadFailed')}</p>
					) : key ? (
						<dl className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
							<div className="min-w-0">
								<dt className="text-secondary">{t('key.prefix')}</dt>
								<dd className="mt-0.5 truncate font-mono text-body">
									{key.start}…
								</dd>
							</div>
							<div className="min-w-0">
								<dt className="text-secondary">{t('key.created')}</dt>
								<dd className="mt-0.5 truncate text-body">
									{formatDate(key.created_at)}
								</dd>
							</div>
							<div className="min-w-0">
								<dt className="text-secondary">{t('key.lastUsed')}</dt>
								<dd className="mt-0.5 truncate text-body">
									{key.last_request
										? formatDate(key.last_request)
										: t('key.neverUsed')}
								</dd>
							</div>
						</dl>
					) : (
						<div className="mt-3 flex flex-wrap items-center gap-3">
							<Button
								size={Size.SMALL}
								iconPosition="left"
								loading={busy}
								onClick={() => void mint()}
							>
								<Icon name={IconName.Plus} className="h-3.5 w-3.5" />
								{t('key.generate')}
							</Button>
							<p className="text-xs text-secondary">{t('key.none')}</p>
						</div>
					)}

					{token ? (
						<div className="mt-4 rounded-md bg-zinc-900 p-3 dark:bg-zinc-950">
							<p className="flex items-start gap-2 text-xs text-warning-text">
								<Icon
									name={IconName.Lightning}
									className="mt-px h-3.5 w-3.5 shrink-0"
								/>
								<span>{t('key.oneTimeWarning')}</span>
							</p>
							<div className="group mt-2 flex items-center gap-2">
								<code className="min-w-0 flex-1 truncate font-mono text-xs text-light">
									{buildKeyedMcpUrl(endpoint, token)}
								</code>
								<CopyButton
									text={buildKeyedMcpUrl(endpoint, token)}
									className="opacity-100"
								/>
							</div>
						</div>
					) : key ? (
						<p className="mt-3 text-xs text-secondary">{t('key.unknownPlaintext')}</p>
					) : null}

					{actionError ? (
						<p className="mt-3 text-xs text-error-text">{t('key.actionFailed')}</p>
					) : null}
				</div>

				<div className="rounded-lg border border-zinc-200 bg-surface-default p-4 dark:border-zinc-700 dark:bg-zinc-900">
					<h2 className="text-sm font-semibold text-heading">{t('authTitle')}</h2>
					<p className="mt-1 text-xs text-body dark:text-secondary">
						{t.rich('authDescription', {
							code: (chunks) => <code className="font-mono">{chunks}</code>,
						})}
					</p>
				</div>

				<div className="space-y-3">
					<div className="min-w-0">
						<h2 className="text-sm font-semibold text-heading">{t('clientsTitle')}</h2>
						<p className="mt-1 text-xs text-secondary">{t('clientsDescription')}</p>
					</div>

					<div
						className="flex flex-wrap gap-2"
						role="radiogroup"
						aria-label={t('modeAria')}
					>
						{(['oauth', 'url', 'header'] as const).map((entry) => (
							<button
								key={entry}
								type="button"
								role="radio"
								aria-checked={mode === entry}
								onClick={() => setMode(entry)}
								className={tabClass(mode === entry)}
							>
								{t(`mode.${entry}`)}
							</button>
						))}
					</div>
					<p className="text-xs text-secondary">{t(`mode.${mode}Hint`)}</p>

					<div className="flex flex-wrap gap-2" role="tablist" aria-label={t('tabsAria')}>
						{snippets.map((entry) => (
							<button
								key={entry.id}
								type="button"
								role="tab"
								aria-selected={entry.id === snippet.id}
								onClick={() => setSelected(entry.id)}
								className={tabClass(entry.id === snippet.id)}
							>
								{t(`clients.${entry.id}.label`)}
							</button>
						))}
					</div>

					<div className="rounded-lg border border-zinc-200 bg-surface-default p-4 dark:border-zinc-700 dark:bg-zinc-900">
						<div className="flex items-start justify-between gap-3">
							<div className="min-w-0">
								<p className="text-xs font-semibold text-heading">
									{t(`clients.${snippet.id}.label`)}
								</p>
								<code className="mt-0.5 block truncate font-mono text-xs text-secondary">
									{t(`clients.${snippet.id}.file`)}
								</code>
							</div>
							<CopyButton
								text={snippet.code}
								disabled={!snippet.copyable}
								className="shrink-0 opacity-100"
							/>
						</div>
						<div className="mt-3 rounded-md bg-zinc-900 px-3 py-2 dark:bg-zinc-950">
							<pre className="overflow-x-auto font-mono text-xs whitespace-pre text-light">
								{snippet.code}
							</pre>
						</div>
						{mode === 'url' ? (
							<p className="mt-2 text-xs text-secondary">{t('mode.urlKeyNote')}</p>
						) : null}
						<p className="mt-3 text-xs text-body dark:text-secondary">
							{t(`clients.${snippet.id}.hint`)}
						</p>
						{!snippet.copyable ? (
							<p className="mt-2 text-xs text-warning-text">
								{key ? t('key.unknownPlaintext') : t('key.placeholderNote')}
							</p>
						) : null}
					</div>
				</div>
			</div>
		</main>
	);
};
