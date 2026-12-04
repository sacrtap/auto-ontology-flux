// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/**
 * Fails when user-visible English is written straight into a component or a
 * route handler instead of going through a `next-intl` catalog.
 *
 * This is a safety net, not a complete parser: it checks JSX text nodes, the
 * attributes that end up in the DOM, and the `error` strings route handlers
 * return. Strings held in arrays, template literals with substitutions, and
 * framework metadata still need review, which is why every namespace is typed
 * against `en` and every page is walked once per locale.
 *
 * Run with `pnpm lint:i18n`.
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Node, Project, SyntaxKind } from 'ts-morph';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

/** Attributes whose value is read by a person (or a screen reader). */
const TEXT_ATTRIBUTES: Record<string, true> = {
	'aria-label': true,
	alt: true,
	description: true,
	emptyMessage: true,
	label: true,
	placeholder: true,
	title: true,
};

/** Text that is deliberately not translated: brands, formats, protocol names. */
const ALLOWED_TEXT: Record<string, true> = {
	AI: true,
	API: true,
	'Auto Ontology': true,
	'Auto Ontology Agent': true,
	'Auto-Ontology': true,
	Apache: true,
	BEAVER: true,
	BIRD: true,
	'BIRD-Interact': true,
	BigQuery: true,
	CSV: true,
	ClickHouse: true,
	Databricks: true,
	English: true,
	HeavyDB: true,
	HTTP: true,
	HTTPS: true,
	ID: true,
	JSON: true,
	KumoRFM: true,
	Kyuubi: true,
	LLM: true,
	MCP: true,
	MySQL: true,
	NVIDIA: true,
	'NVIDIA Auto Ontology': true,
	OAuth: true,
	Ossie: true,
	PII: true,
	PQL: true,
	PostgreSQL: true,
	SQL: true,
	SSO: true,
	Snowflake: true,
	Trino: true,
	URL: true,
	USD: true,
	UUID: true,
	'Wide World Importers': true,
	YAML: true,
};

type Finding = {
	file: string;
	line: number;
	kind: 'jsx-text' | 'attribute' | 'api-error';
	text: string;
};

const stripEntities = (text: string): string => text.replace(/&[a-z]+;/gi, ' ');

const hasWords = (text: string): boolean => /[A-Za-z]/.test(text);

const isAllowed = (text: string): boolean => {
	const normalized = stripEntities(text).replace(/\s+/g, ' ').trim();
	if (!normalized) return true;
	if (Object.hasOwn(ALLOWED_TEXT, normalized)) return true;
	// Pure punctuation/numbers, SQL keywords, snake_case, and camelCase
	// identifiers carry no prose. A capitalized single word ("Chat",
	// "Settings") is prose and must be catalogued, so it is not allowed here.
	return (
		/^[\d\s.,:;!?%(){}[\]<>/\\|@#$^&*+=~`'"-]+$/.test(normalized) ||
		/^[A-Z][A-Z0-9_]+$/.test(normalized) ||
		/^[a-z][a-z0-9]*(_[a-z0-9]+)+$/.test(normalized) ||
		/^[a-z][a-z0-9]*[A-Z][A-Za-z0-9]*$/.test(normalized) ||
		/^(?:true|false|null|undefined|NaN)$/.test(normalized)
	);
};

const project = new Project({
	tsConfigFilePath: path.join(ROOT, 'tsconfig.json'),
	skipAddingFilesFromTsConfig: true,
});

project.addSourceFilesAtPaths([
	path.join(ROOT, 'app/**/*.tsx'),
	path.join(ROOT, 'components/**/*.tsx'),
	path.join(ROOT, 'common/**/*.tsx'),
	path.join(ROOT, 'contexts/**/*.tsx'),
	path.join(ROOT, 'app/api/**/*.ts'),
]);

const findings: Finding[] = [];

const record = (file: string, line: number, kind: Finding['kind'], text: string) => {
	findings.push({ file: path.relative(ROOT, file), line, kind, text });
};

for (const sourceFile of project.getSourceFiles()) {
	const file = sourceFile.getFilePath();
	if (
		file.includes(`${path.sep}app${path.sep}api${path.sep}auth${path.sep}`) ||
		file.endsWith('.test.ts') ||
		file.endsWith('.test.tsx')
	) {
		continue;
	}

	for (const textNode of sourceFile.getDescendantsOfKind(SyntaxKind.JsxText)) {
		const raw = textNode.getText();
		const text = stripEntities(raw).trim();
		if (hasWords(text) && !isAllowed(text)) {
			record(file, textNode.getStartLineNumber(), 'jsx-text', text);
		}
	}

	for (const attribute of sourceFile.getDescendantsOfKind(SyntaxKind.JsxAttribute)) {
		const name = attribute.getNameNode().getText();
		if (!Object.hasOwn(TEXT_ATTRIBUTES, name)) continue;

		const initializer = attribute.getInitializer();
		if (!initializer || !Node.isStringLiteral(initializer)) continue;

		const text = initializer.getLiteralText().trim();
		if (hasWords(text) && !isAllowed(text)) {
			record(file, attribute.getStartLineNumber(), 'attribute', `${name}="${text}"`);
		}
	}

	if (file.endsWith(`${path.sep}route.ts`)) {
		for (const assignment of sourceFile.getDescendantsOfKind(SyntaxKind.PropertyAssignment)) {
			if (assignment.getName() !== 'error') continue;
			const initializer = assignment.getInitializer();
			if (initializer && Node.isStringLiteral(initializer)) {
				const text = initializer.getLiteralText().trim();
				if (hasWords(text) && !isAllowed(text)) {
					record(file, assignment.getStartLineNumber(), 'api-error', text);
				}
			}
		}

		for (const expression of sourceFile.getDescendantsOfKind(SyntaxKind.NewExpression)) {
			if (expression.getExpression().getText() !== 'Response') continue;
			const [body] = expression.getArguments();
			if (body && Node.isStringLiteral(body)) {
				const text = body.getLiteralText().trim();
				if (hasWords(text) && !isAllowed(text)) {
					record(file, expression.getStartLineNumber(), 'api-error', text);
				}
			}
		}
	}
}

if (findings.length === 0) {
	console.log('i18n coverage: no un-catalogued user-visible strings found.');
} else {
	for (const finding of findings) {
		console.log(`${finding.file}:${finding.line}  ${finding.kind}  ${finding.text}`);
	}
	console.error(
		`\ni18n coverage: ${findings.length} string(s) bypass the message catalogs. ` +
			'Move them into the owning namespace, or add a deliberate allowlist entry.',
	);
	process.exitCode = 1;
}
