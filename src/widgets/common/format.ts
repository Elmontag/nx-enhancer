/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { locale } from '@/shared/l10n'

/**
 *
 * @param n
 */
export function bytes(n: number): string {
	if (!Number.isFinite(n) || n < 0) {
		return '–'
	}
	const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']
	let i = 0
	while (n >= 1024 && i < units.length - 1) {
		n /= 1024
		i++
	}
	return n.toLocaleString(locale(), { maximumFractionDigits: n < 10 && i > 0 ? 1 : 0 }) + ' ' + units[i]
}

/**
 *
 * @param part
 * @param total
 */
export function percent(part: number, total: number): number {
	return total > 0 ? Math.max(0, Math.min(100, (part / total) * 100)) : 0
}
