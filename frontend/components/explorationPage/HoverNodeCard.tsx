// SPDX-FileCopyrightText: Copyright (c) 2024-2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

'use client';

import { useTranslations } from 'next-intl';
import { Icon, IconName } from '@/common/icons';
import { catalogNodeInfo, catalogNodeLabel } from '@/components/dataPage/catalog-node-utils';
import { ExplorationLayer } from '@/enums/exploration';
import type { ExplorationNode } from '@/types/exploration';
import { ZonesRow } from '@/common/SinglePageComposer';

type HoverNodeCardProps = {
	node: ExplorationNode;
	x: number;
	y: number;
};

/** Read-only preview card that follows the cursor while hovering a graph node. */
export const HoverNodeCard = ({ node, x, y }: HoverNodeCardProps) => {
	const t = useTranslations('Exploration');
	const tNodeKinds = useTranslations('Data.nodeKinds');
	const isSemantic = node.layer === ExplorationLayer.Semantic;

	return (
		<aside
			// Graph canvas positions are runtime coordinates and cannot be static Tailwind classes.
			// Read-only preview: pointer-events-none so it never intercepts hover/click
			// on the graph beneath it. Actionable links only live in the click card.
			style={{ left: x, top: y }}
			className="pointer-events-none absolute z-30 w-[min(25rem,calc(100%-2rem))] rounded-lg border border-zinc-200 bg-surface-default p-3 shadow-xl dark:border-zinc-700 dark:bg-zinc-900"
		>
			<div className="flex items-start gap-2">
				<Icon
					name={
						node.layer === ExplorationLayer.Semantic
							? IconName.Terms
							: catalogNodeInfo[node.nodeType].icon
					}
					className={`mt-0.5 h-5 w-5 shrink-0 ${
						isSemantic ? 'text-obj-term' : 'text-obj-term'
					}`}
				/>
				<div className="min-w-0 flex-1">
					<div className="flex items-baseline gap-2">
						<h2 className="truncate text-sm font-semibold text-heading">{node.name}</h2>
						<span className="shrink-0 text-xs capitalize text-secondary">
							{node.layer === ExplorationLayer.Semantic
								? t('legend.term')
								: catalogNodeLabel(tNodeKinds, node.nodeType)}
						</span>
					</div>
					{node.layer === ExplorationLayer.Data && (
						<p className="mt-0.5 truncate text-xs text-secondary">
							{node.databaseName} • {node.schemaName}
						</p>
					)}
					{node.layer === ExplorationLayer.Semantic && node.synonyms.length > 0 && (
						<p className="mt-0.5 truncate text-xs text-secondary">
							{t('hover.synonyms', { synonyms: node.synonyms.join(', ') })}
						</p>
					)}
					<p className="mt-1 line-clamp-2 text-xs text-secondary">
						{node.description || t('hover.noDescription')}
					</p>
				</div>
			</div>

			{node.layer === ExplorationLayer.Data ? (
				<dl className="mt-3 grid grid-cols-2 overflow-hidden rounded-md border border-zinc-200 text-xs dark:border-zinc-700">
					{[
						{ label: t('hover.columns'), value: node.columnsCount },
						{ label: t('hover.sqlQueries'), value: node.sqlCount },
						{ label: t('hover.terms'), value: node.termsCount },
						{ label: t('hover.relatedTables'), value: node.relationshipCount },
					].map((item, index) => (
						<div
							key={item.label}
							className={`px-3 py-2 ${
								index % 2 === 0
									? 'border-r border-zinc-200 dark:border-zinc-700'
									: ''
							} ${index < 2 ? 'border-b border-zinc-200 dark:border-zinc-700' : ''}`}
						>
							<dt className="text-secondary">{item.label}</dt>
							<dd className="mt-0.5 font-semibold text-body">{item.value}</dd>
						</div>
					))}
				</dl>
			) : (
				<dl className="mt-3 grid grid-cols-3 overflow-hidden rounded-md border border-zinc-200 text-xs dark:border-zinc-700">
					{[
						{ label: t('hover.relatedTerms'), value: node.relationshipCount },
						{ label: t('hover.attributeColumns'), value: node.columnAttributesCount },
						{ label: t('hover.sqlAttributes'), value: node.sqlAttributesCount },
					].map((item, index) => (
						<div
							key={item.label}
							className={`px-3 py-2 ${
								index < 2 ? 'border-r border-zinc-200 dark:border-zinc-700' : ''
							}`}
						>
							<dt className="text-secondary">{item.label}</dt>
							<dd className="mt-0.5 font-semibold text-body">{item.value}</dd>
						</div>
					))}
				</dl>
			)}

			<ZonesRow zones={node.zones} />
		</aside>
	);
};
