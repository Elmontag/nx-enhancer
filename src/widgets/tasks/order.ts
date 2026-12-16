/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { day0 } from '../common/days'

/**
 * Order of the task list: overdue first (longest first), then today, then by date, last
 * what has no date.
 *
 * @param list tasks with an optional due date
 */
export function byUrgency<T extends { due: Date | null }>(list: T[]): T[] {
	return [...list].sort((a, b) => (a.due ? +a.due : Infinity) - (b.due ? +b.due : Infinity) || 0)
}

export const isOverdue = (due: Date | null, now: Date): boolean => !!due && due < day0(now)
export const isDueToday = (due: Date | null, now: Date): boolean => !!due && due >= day0(now) && due < day0(now, 1)
