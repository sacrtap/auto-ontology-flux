// SPDX-FileCopyrightText: Copyright (c) 2024-2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

'use client';

import { useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/common/Button';
import { EmptyState } from '@/common/EmptyState';
import { Size, ButtonTheme } from '@/enums/button';
import { ToastVariant } from '@/enums/toast';
import { Icon, IconName } from '@/common/icons';
import { SkeletonTable } from '@/common/Skeleton';
import { Table } from '@/common/Table';
import { Toast } from '@/common/Toast';
import { analyticsApi } from '@/api/analytics';
import { useFormatDate } from '@/common/useFormatDate';
import { usePagination } from '@/hooks/usePagination';
import type { ConversationAnalytics } from '@/types/analytics';
import type { TableColumn } from '@/types/table';

const escapeCsv = (value: string) => `"${value.replace(/"/g, '""')}"`;

export const AnalyticsView = () => {
	const t = useTranslations('Analytics');
	const formatDate = useFormatDate();
	const [rows, setRows] = useState<ConversationAnalytics[]>([]);
	const [total, setTotal] = useState(0);
	const [loading, setLoading] = useState(true);
	const [downloading, setDownloading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	// Kept apart from `error`: the table below only renders while `error` is
	// null, so a failed export must not take the rows already on screen with it.
	const [downloadError, setDownloadError] = useState<string | null>(null);
	const { skip, pageSize, pagination } = usePagination({ totalItems: total });

	// Built here rather than at module scope: the headers and the date cells
	// both read the active language, and the table is rebuilt when it changes.
	const columns = useMemo<TableColumn<ConversationAnalytics>[]>(
		() => [
			{
				key: 'question_timestamp',
				header: t('columns.timestamp'),
				width: 'w-44',
				nowrap: true,
				className: 'text-body',
				cell: (row) => formatDate(row.question_timestamp),
			},
			{
				key: 'user',
				header: t('columns.user'),
				width: 'w-40',
				nowrap: true,
				truncate: true,
				className: 'text-body',
				cell: (row) => row.user.name || row.user.email,
				title: (row) => row.user.name || row.user.email,
			},
			{
				key: 'source',
				header: t('columns.source'),
				width: 'w-24',
				nowrap: true,
				className: 'text-body uppercase',
				cell: (row) => row.source ?? '—',
				title: (row) => row.source ?? '',
			},
			{
				key: 'question',
				header: t('columns.question'),
				truncate: true,
				className: 'text-body',
				cell: (row) => row.question,
				title: (row) => row.question ?? '',
			},
			{
				key: 'response',
				header: t('columns.reasoning'),
				truncate: true,
				className: 'text-body',
				cell: (row) => row.response,
				title: (row) => row.response ?? '',
			},
			{
				key: 'sql',
				header: t('columns.sql'),
				truncate: true,
				cell: (row) => row.sql,
				title: (row) => row.sql ?? '',
			},
		],
		[t, formatDate],
	);

	useEffect(() => {
		let cancelled = false;

		(async () => {
			setLoading(true);
			const res = await analyticsApi.list({ skip, limit: pageSize });
			if (cancelled) return;
			if (res.error) {
				// The page already on screen is left alone: dropping the total
				// would collapse the pager to page one and send the request for
				// it, so a single failed request would cost two.
				setError(res.message ?? t('errors.load'));
			} else {
				setError(null);
				setRows(res.data ?? []);
				setTotal(res.total);
			}
			setLoading(false);
		})();

		return () => {
			cancelled = true;
		};
	}, [skip, pageSize, t]);

	/**
	 * The CSV's own header line, in the active language. The file is data
	 * rather than UI, but its headings are the same words the table shows, so
	 * they come from the same catalog.
	 */
	const downloadRows = (analytics: ConversationAnalytics[]) => {
		const lines = [
			// Unquoted, like every export this file has written: the headings
			// are single words in both languages, and quoting them would change
			// the bytes of a file somebody may already parse.
			[
				t('columns.timestamp'),
				t('columns.user'),
				t('columns.source'),
				t('columns.question'),
				t('columns.reasoning'),
				t('columns.sql'),
			].join(','),
			...analytics.map((row) =>
				[
					formatDate(row.question_timestamp),
					row.user.name || row.user.email,
					row.source ?? '',
					row.question ?? '',
					row.response ?? '',
					row.sql ?? '',
				]
					.map(escapeCsv)
					.join(','),
			),
		];
		const csv = lines.join('\r\n');

		const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
		const url = URL.createObjectURL(blob);
		const filename = `auto-ontology-analytics-${formatDate(Date.now(), 'YYYY-MM')}.csv`;
		const anchor = document.createElement('a');
		anchor.href = url;
		anchor.download = filename;
		document.body.appendChild(anchor);
		anchor.click();
		anchor.remove();
		URL.revokeObjectURL(url);
	};

	const handleDownload = async () => {
		setDownloading(true);
		setDownloadError(null);
		const res = await analyticsApi.list();
		setDownloading(false);
		if (res.error) {
			setDownloadError(res.message ?? t('errors.download'));
			return;
		}
		downloadRows(res.data ?? []);
	};

	return (
		<div className="flex h-full w-full flex-col bg-surface-default dark:bg-zinc-950">
			<header className="flex items-center gap-3 border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
				<Icon name={IconName.ChartLine} className="h-5 w-5 text-body" />
				<h1 className="text-xl font-semibold text-heading">{t('title')}</h1>
				<div className="ml-auto">
					<Button
						theme={ButtonTheme.Primary}
						size={Size.REGULAR}
						type="button"
						onClick={handleDownload}
						disabled={total === 0 || downloading}
						shadow
					>
						{downloading ? t('preparing') : t('download')}
					</Button>
				</div>
			</header>

			<div className="flex-1 overflow-y-auto px-6 py-6">
				{loading && (
					<div role="status" aria-label={t('loading')}>
						<SkeletonTable columns={6} rows={10} />
					</div>
				)}

				{!loading && error == null && total === 0 && (
					<EmptyState
						icon={IconName.ChartLine}
						title={t('empty.title')}
						description={t('empty.description')}
					/>
				)}

				{!loading && error == null && rows.length > 0 && (
					<Table
						columns={columns}
						rows={rows}
						rowKey={(row) => row.id}
						pagination={pagination}
					/>
				)}
			</div>

			<Toast
				open={error !== null}
				message={error ?? ''}
				title={t('errors.loadTitle')}
				variant={ToastVariant.Error}
				onClose={() => setError(null)}
			/>

			<Toast
				open={downloadError !== null}
				message={downloadError ?? ''}
				title={t('errors.downloadTitle')}
				variant={ToastVariant.Error}
				onClose={() => setDownloadError(null)}
			/>
		</div>
	);
};
