// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';

import en from './en';
import zhCN from './zh-CN';

type Tree = { [key: string]: string | Tree };

const flatten = (tree: Tree, prefix = ''): Map<string, string> => {
	const leaves = new Map<string, string>();
	for (const [key, value] of Object.entries(tree)) {
		const path = prefix ? `${prefix}.${key}` : key;
		if (typeof value === 'string') {
			leaves.set(path, value);
		} else {
			for (const [leafPath, leaf] of flatten(value, path)) leaves.set(leafPath, leaf);
		}
	}
	return leaves;
};

const placeholders = (message: string): string[] =>
	[...message.matchAll(/\{\s*([a-zA-Z0-9_]+)/g)].map((match) => match[1]).sort();

describe('message catalogs', () => {
	const english = flatten(en as Tree);
	const chinese = flatten(zhCN as Tree);

	it('define the same keys in every locale', () => {
		expect([...chinese.keys()].sort()).toEqual([...english.keys()].sort());
	});

	it('keep the same ICU placeholders in every translation', () => {
		for (const [key, message] of english) {
			const translation = chinese.get(key);
			expect(translation, `missing ${key}`).toBeDefined();
			expect(placeholders(translation ?? ''), `placeholders in ${key}`).toEqual(
				placeholders(message),
			);
		}
	});
});
