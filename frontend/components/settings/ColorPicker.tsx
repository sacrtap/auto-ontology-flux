// SPDX-FileCopyrightText: Copyright (c) 2024-2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

'use client';

import { useTranslations } from 'next-intl';
import { Popover } from '@/common/Popover';
import { ColorSwatch } from '@/components/settings/ColorSwatch';
import { Size } from '@/enums/button';

export type ColorName = 'sky' | 'violet' | 'pink' | 'orange' | 'teal' | 'amber';

export type ColorOption = {
	value: string;
	labelKey: ColorName;
	colorClass: string;
};

type ColorPickerProps = {
	colors: readonly ColorOption[];
	value: string;
	onChange: (next: string) => void;
	fallbackColorClass?: string;
};

export const ColorPicker = ({
	colors,
	value,
	onChange,
	fallbackColorClass = 'bg-disabled',
}: ColorPickerProps) => {
	const t = useTranslations('Settings.colors');
	const selectedColorClass =
		colors.find((color) => color.value === value)?.colorClass ?? fallbackColorClass;

	return (
		<Popover
			className="shrink-0"
			panelClassName="w-40 p-2"
			trigger={({ toggle }) => (
				<ColorSwatch
					colorClass={selectedColorClass}
					size={Size.LARGE}
					onClick={toggle}
					aria-label={t('pick')}
					title={t('pick')}
				/>
			)}
		>
			{({ close }) => (
				<div className="grid grid-cols-3 gap-2">
					{colors.map((color) => {
						const label = t(color.labelKey);
						return (
							<ColorSwatch
								key={color.value}
								colorClass={color.colorClass}
								selected={value === color.value}
								onClick={() => {
									onChange(color.value);
									close();
								}}
								title={label}
								aria-label={t('colorLabel', { label })}
							/>
						);
					})}
				</div>
			)}
		</Popover>
	);
};
