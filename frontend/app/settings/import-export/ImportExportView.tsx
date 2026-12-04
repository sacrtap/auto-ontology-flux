// SPDX-FileCopyrightText: Copyright (c) 2024-2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { datasources } from '@/api/datasources';
import { modelInterchangeApi } from '@/api/modelInterchange';
import { Button } from '@/common/Button';
import { FileUpload } from '@/common/FileUpload';
import { Icon, IconName } from '@/common/icons';
import { ConfirmModal } from '@/common/modal';
import { ProgressBar } from '@/common/ProgressBar';
import { SkeletonRows } from '@/common/Skeleton';
import { Toast } from '@/common/Toast';
import { Toggle } from '@/common/Toggle';
import { ButtonTheme, Size } from '@/enums/button';
import { ModelFormat } from '@/enums/modelInterchange';
import { ToastVariant } from '@/enums/toast';
import { useSmoothProgress } from '@/lib/useSmoothProgress';
import type { Database } from '@/types/datasources';
import type { ImportEntityCounts, ImportSummary } from '@/types/modelInterchange';

const FORMAT_LABEL_KEY: Record<ModelFormat, 'formats.autoOntology' | 'formats.ossie'> = {
	[ModelFormat.AUTO_ONTOLOGY]: 'formats.autoOntology',
	[ModelFormat.OSSIE]: 'formats.ossie',
};

const FORMAT_DESCRIPTION_KEY: Record<
	ModelFormat,
	'formatDescriptions.autoOntology' | 'formatDescriptions.ossie'
> = {
	[ModelFormat.AUTO_ONTOLOGY]: 'formatDescriptions.autoOntology',
	[ModelFormat.OSSIE]: 'formatDescriptions.ossie',
};

const ENTITY_KEY: Record<
	keyof ImportEntityCounts,
	| 'databases'
	| 'schemas'
	| 'tables'
	| 'columns'
	| 'terms'
	| 'columnAttributes'
	| 'sqlAttributes'
	| 'customAnalyses'
> = {
	databases: 'databases',
	schemas: 'schemas',
	tables: 'tables',
	columns: 'columns',
	terms: 'terms',
	column_attributes: 'columnAttributes',
	sql_attributes: 'sqlAttributes',
	custom_analyses: 'customAnalyses',
};

const EXPORT_FILENAME: Record<ModelFormat, string> = {
	[ModelFormat.AUTO_ONTOLOGY]: 'auto-ontology-model.yaml',
	[ModelFormat.OSSIE]: 'ossie-model.yaml',
};

// The Ossie semantic model, ontology and mapping, which are separate documents.
const OSSIE_WITH_ONTOLOGY_FILENAME = 'ossie-model.zip';

const downloadBlob = (blob: Blob, filename: string) => {
	const url = URL.createObjectURL(blob);
	const link = document.createElement('a');
	link.href = url;
	link.download = filename;
	document.body.appendChild(link);
	link.click();
	link.remove();
	URL.revokeObjectURL(url);
};

const createdCountEntries = (counts: ImportEntityCounts): [string, number][] =>
	Object.entries(counts).filter(([, value]) => value > 0);

const checkboxClassName = 'h-4 w-4 rounded border-zinc-200 text-action focus:ring-action/30';

const radioClassName = 'mt-0.5 h-4 w-4 border-zinc-200 text-action focus:ring-action/30';

const isYamlFile = (file: File): boolean => /\.ya?ml$/i.test(file.name);

const validateYamlFile = (file: File, invalidMessage: string): string | null =>
	isYamlFile(file) ? null : invalidMessage;

export const ImportExportView = () => {
	const t = useTranslations('Settings.importExport');
	const [databases, setDatabases] = useState<Database[]>([]);
	const [databasesLoading, setDatabasesLoading] = useState(true);
	const [databasesError, setDatabasesError] = useState<string | null>(null);
	const [selectedDbIds, setSelectedDbIds] = useState<Set<string>>(new Set());

	const [exportFormat, setExportFormat] = useState<ModelFormat>(ModelFormat.AUTO_ONTOLOGY);
	const [includeOntology, setIncludeOntology] = useState(true);
	const [exporting, setExporting] = useState(false);
	const [exportError, setExportError] = useState<string | null>(null);
	const [exportMessage, setExportMessage] = useState<string | null>(null);
	const exportProgress = useSmoothProgress();

	const [importFile, setImportFile] = useState<File | null>(null);
	const [replace, setReplace] = useState(true);
	const [embed, setEmbed] = useState(true);
	const [confirmImportOpen, setConfirmImportOpen] = useState(false);
	const [importing, setImporting] = useState(false);
	const [importError, setImportError] = useState<string | null>(null);
	const [importSummary, setImportSummary] = useState<ImportSummary | null>(null);

	useEffect(() => {
		let active = true;
		void (async () => {
			setDatabasesLoading(true);
			const res = await datasources.getDBs();
			if (!active) return;
			if (res.error) {
				setDatabasesError(res.message ?? t('export.loadDatabasesFailed'));
				setDatabases([]);
			} else {
				const data = res.data ?? [];
				setDatabasesError(null);
				setDatabases(data);
				// Default to exporting everything.
				setSelectedDbIds(new Set(data.map((db) => db.id)));
			}
			setDatabasesLoading(false);
		})();
		return () => {
			active = false;
		};
	}, [t]);

	const allSelected = databases.length > 0 && selectedDbIds.size === databases.length;

	const toggleDatabase = (id: string) => {
		setSelectedDbIds((prev) => {
			const next = new Set(prev);
			if (next.has(id)) {
				next.delete(id);
			} else {
				next.add(id);
			}
			return next;
		});
	};

	const toggleSelectAll = () => {
		setSelectedDbIds(allSelected ? new Set() : new Set(databases.map((db) => db.id)));
	};

	const handleExport = async () => {
		if (selectedDbIds.size === 0 || exporting) return;
		const withOntology = exportFormat === ModelFormat.OSSIE && includeOntology;
		setExporting(true);
		setExportError(null);
		// The YAML arrives in one response, so this eases toward 90% while we
		// wait, then `complete()` snaps to 100% when the file is ready.
		exportProgress.start({
			tauMs:
				2200 + selectedDbIds.size * 450 + (exportFormat === ModelFormat.OSSIE ? 1200 : 0),
		});
		try {
			const res = await modelInterchangeApi.exportModel(
				Array.from(selectedDbIds),
				exportFormat,
				withOntology,
			);
			if (res.error) {
				exportProgress.fail();
				setExportError(res.message ?? t('export.exportFailed'));
				return;
			}
			await exportProgress.complete();
			downloadBlob(
				res.blob,
				withOntology ? OSSIE_WITH_ONTOLOGY_FILENAME : EXPORT_FILENAME[exportFormat],
			);
			setExportMessage(
				withOntology
					? t('export.successWithOntology', {
							format: t(FORMAT_LABEL_KEY[exportFormat]),
						})
					: t('export.success', { format: t(FORMAT_LABEL_KEY[exportFormat]) }),
			);
		} catch {
			exportProgress.fail();
			setExportError(t('export.exportFailed'));
		} finally {
			setExporting(false);
		}
	};

	const handleImportFileChange = (file: File | null) => {
		setImportFile(file);
		setImportError(null);
		setImportSummary(null);
	};

	const handleRequestImport = () => {
		if (!importFile || importing) return;
		setImportError(null);
		setConfirmImportOpen(true);
	};

	const handleCancelImport = () => {
		if (importing) return;
		setConfirmImportOpen(false);
	};

	const handleConfirmImport = async () => {
		if (!importFile) return;
		setImporting(true);
		setImportError(null);
		const res = await modelInterchangeApi.importModel(importFile, { replace, embed });
		setImporting(false);

		if (res.error) {
			setImportError(res.message ?? t('import.importFailed'));
			return;
		}

		setImportSummary(res.summary);
		setConfirmImportOpen(false);
		setImportFile(null);
	};

	return (
		<div className="mx-auto w-full max-w-2xl space-y-6">
			<h1 className="text-xl font-semibold text-heading">{t('title')}</h1>

			<section className="rounded-lg border border-zinc-200 p-5 dark:border-zinc-700">
				<h2 className="text-sm font-semibold text-heading">{t('export.title')}</h2>
				<p className="mt-1 text-xs text-secondary">{t('export.description')}</p>

				<fieldset className="mt-4">
					<legend className="text-xs font-semibold text-heading">
						{t('export.format')}
					</legend>
					<div className="mt-2 grid gap-2 sm:grid-cols-2">
						{[ModelFormat.AUTO_ONTOLOGY, ModelFormat.OSSIE].map((value) => (
							<label
								key={value}
								className="flex cursor-pointer items-start gap-2 rounded-lg border border-zinc-200 px-3 py-2 hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800/80"
							>
								<input
									type="radio"
									name="export-format"
									value={value}
									checked={exportFormat === value}
									onChange={() => setExportFormat(value)}
									className={radioClassName}
								/>
								<span>
									<span className="block text-sm font-semibold text-heading">
										{t(FORMAT_LABEL_KEY[value])}
									</span>
									<span className="block text-xs text-secondary">
										{t(FORMAT_DESCRIPTION_KEY[value])}
									</span>
								</span>
							</label>
						))}
					</div>
				</fieldset>

				{exportFormat === ModelFormat.OSSIE ? (
					<div className="mt-3 flex items-center justify-between rounded-lg border border-zinc-200 px-4 py-3 dark:border-zinc-700">
						<div className="flex flex-col">
							<span className="text-sm font-semibold text-heading">
								{t('export.includeTitle')}
							</span>
							<span className="text-xs text-secondary">
								{t('export.includeDescription')}
							</span>
						</div>
						<Toggle
							checked={includeOntology}
							aria-label={t('export.includeAria')}
							onChange={setIncludeOntology}
						/>
					</div>
				) : null}

				{databasesLoading ? (
					<div className="mt-4">
						<SkeletonRows rows={3} />
					</div>
				) : databasesError ? (
					<p className="mt-4 text-sm text-error-text">{databasesError}</p>
				) : databases.length === 0 ? (
					<p className="mt-4 text-sm text-secondary">{t('export.noDatabases')}</p>
				) : (
					<div className="mt-4 space-y-2">
						<label className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 hover:bg-zinc-50 dark:hover:bg-zinc-800/80">
							<input
								type="checkbox"
								checked={allSelected}
								onChange={toggleSelectAll}
								className={checkboxClassName}
							/>
							<span className="text-sm font-semibold text-heading">
								{allSelected ? t('export.deselectAll') : t('export.selectAll')}
							</span>
						</label>
						<div className="max-h-56 overflow-y-auto rounded-md border border-zinc-100 dark:border-zinc-800">
							{databases.map((db) => (
								<label
									key={db.id}
									className="flex cursor-pointer items-center gap-3 border-b border-zinc-100 px-3 py-2 last:border-b-0 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800/80"
								>
									<input
										type="checkbox"
										checked={selectedDbIds.has(db.id)}
										onChange={() => toggleDatabase(db.id)}
										className={checkboxClassName}
									/>
									<span className="text-sm text-heading">{db.name}</span>
								</label>
							))}
						</div>
					</div>
				)}

				{exportError ? <p className="mt-3 text-sm text-error-text">{exportError}</p> : null}

				{exporting ? (
					<ProgressBar
						value={exportProgress.value}
						showValue
						label={t('export.exportingLabel')}
						className="mt-4"
						aria-label={t('export.exportingAria', {
							percent: Math.round(exportProgress.value),
						})}
					/>
				) : null}

				<div className="mt-4 flex justify-end">
					<Button
						theme={ButtonTheme.Primary}
						size={Size.REGULAR}
						type="button"
						onClick={() => {
							void handleExport();
						}}
						disabled={selectedDbIds.size === 0 || exporting || databasesLoading}
						loading={exporting}
						iconPosition="left"
					>
						<Icon name={IconName.Download} className="h-4 w-4" />
						{exporting ? t('export.exporting') : t('export.button')}
					</Button>
				</div>
			</section>

			<section className="rounded-lg border border-zinc-200 p-5 dark:border-zinc-700">
				<h2 className="text-sm font-semibold text-heading">{t('import.title')}</h2>
				<p className="mt-1 text-xs text-secondary">{t('import.description')}</p>

				<FileUpload
					value={importFile}
					onChange={handleImportFileChange}
					onError={setImportError}
					validate={(file) => validateYamlFile(file, t('import.invalidFile'))}
					label={t('import.uploadLabel')}
					accept=".yaml,.yml"
					description={t('import.uploadDescription')}
					aria-label={t('import.uploadAria')}
					className="mt-4"
				/>

				{importError && !confirmImportOpen ? (
					<p className="mt-2 text-sm text-error-text">{importError}</p>
				) : null}

				<div className="mt-4 flex items-center justify-between rounded-lg border border-zinc-200 px-4 py-3 dark:border-zinc-700">
					<div className="flex flex-col">
						<span className="text-sm font-semibold text-heading">
							{t('import.replaceTitle')}
						</span>
						<span className="text-xs text-secondary">
							{t('import.replaceDescription')}
						</span>
					</div>
					<Toggle
						checked={replace}
						aria-label={t('import.replaceAria')}
						onChange={setReplace}
					/>
				</div>

				<div className="mt-3 flex items-center justify-between rounded-lg border border-zinc-200 px-4 py-3 dark:border-zinc-700">
					<div className="flex flex-col">
						<span className="text-sm font-semibold text-heading">
							{t('import.embedTitle')}
						</span>
						<span className="text-xs text-secondary">
							{t('import.embedDescription')}
						</span>
					</div>
					<Toggle
						checked={embed}
						aria-label={t('import.embedAria')}
						onChange={setEmbed}
					/>
				</div>

				{importSummary ? (
					<div className="mt-3 rounded-lg border border-action/30 bg-action-light-hover p-3 text-xs text-body">
						<p className="font-semibold text-heading">{t('import.summary')}</p>
						<ul className="mt-1.5 space-y-0.5">
							<li>
								{t('import.readAs', {
									format: t(FORMAT_LABEL_KEY[importSummary.format]),
								})}
							</li>
							{createdCountEntries(importSummary.created).map(([key, value]) => (
								<li key={key}>
									{t('import.createdEntry', {
										count: value,
										entities: t(
											`import.entities.${ENTITY_KEY[key as keyof ImportEntityCounts]}`,
										),
									})}
								</li>
							))}
							{importSummary.embeddings ? (
								<li>
									{importSummary.embeddings.skipped
										? t('import.embeddingsSkipped')
										: t('import.embedded', {
												dataRows: importSummary.embeddings.data_rows,
												semanticRows:
													importSummary.embeddings.semantic_rows,
											})}
								</li>
							) : null}
						</ul>
					</div>
				) : null}

				<div className="mt-4 flex justify-end">
					<Button
						theme={ButtonTheme.Primary}
						size={Size.REGULAR}
						type="button"
						onClick={handleRequestImport}
						disabled={!importFile || importing}
						iconPosition="left"
					>
						<Icon name={IconName.Upload} className="h-4 w-4" />
						{t('import.button')}
					</Button>
				</div>
			</section>

			<ConfirmModal
				open={confirmImportOpen}
				title={t('import.confirmTitle')}
				message={
					<>
						{t.rich('import.confirmMessage', {
							file: importFile?.name ?? '',
							strong: (chunks) => <strong>{chunks}</strong>,
						})}
						{replace ? (
							<>
								{' '}
								{t.rich('import.confirmReplaceNote', {
									strong: (chunks) => <strong>{chunks}</strong>,
								})}
							</>
						) : null}
					</>
				}
				confirmLabel={t('import.confirm')}
				tone="danger"
				onConfirm={handleConfirmImport}
				onCancel={handleCancelImport}
				confirming={importing}
				error={importError}
			/>

			<Toast
				open={exportMessage !== null}
				message={exportMessage ?? ''}
				variant={ToastVariant.Success}
				onClose={() => setExportMessage(null)}
			/>
		</div>
	);
};
