/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { Size } from '@/shared/types'

/**
 * Row grid of the dashboard: six tracks, S = 2, M = 4, L = 6. Each row is L, M+S or S+S+S;
 * flat cards (½) stack with the next small card in one S place. The order the person chose
 * stays: only direct neighbours move up. An incomplete row shares its width.
 */
export interface Cell<T> { items: Array<{ item: T, size: Size }>, width: number }
export type Row<T> = Array<Cell<T>>

const small = (s: Size | undefined) => s === 's' || s === 'h'

/**
 * Packs cards into rows.
 *
 * @param input cards in their order with their size
 * @param cols columns the width allows (1 to 3)
 */
export function packRows<T>(input: Array<{ item: T, size: Size }>, cols: number): Array<Row<T>> {
	const q = input.map((x) => ({ ...x, size: cols === 2 && x.size === 'm' ? 'l' as Size : x.size }))
	const take = (): Array<{ item: T, size: Size }> | null => {
		if (!small(q[0]?.size)) {
			return null
		}
		const a = q.shift()!
		if (a.size === 'h' && small(q[0]?.size)) {
			return [a, q.shift()!]
		}
		return [a]
	}
	const rows: Array<Row<T>> = []
	while (q.length) {
		const x = q[0]!
		if (cols === 1) {
			q.shift()
			rows.push([{ items: [x], width: 6 }])
		} else if (x.size === 'l') {
			q.shift()
			rows.push([{ items: [x], width: 6 }])
		} else if (x.size === 'm') {
			q.shift()
			const s = take()
			rows.push(s ? [{ items: [x], width: 4 }, { items: s, width: 2 }] : [{ items: [x], width: 6 }])
		} else {
			const first = take()!
			if (cols === 3 && q[0]?.size === 'm') {
				rows.push([{ items: first, width: 2 }, { items: [q.shift()!], width: 4 }])
				continue
			}
			const cells = [first]
			let next: ReturnType<typeof take>
			while (cells.length < (cols === 3 ? 3 : 2) && (next = take())) {
				cells.push(next)
			}
			rows.push(cells.map((items) => ({ items, width: 6 / cells.length })))
		}
	}
	return rows
}

export interface Placement { column: string, row: string }

/**
 * Grid lines for every card plus the row tracks: a stacked cell gets two sub rows
 * (min-content for the flat card, auto for the rest).
 *
 * @param rows packed rows
 * @param firstRow grid line of the first card row
 */
export function place<T>(rows: Array<Row<T>>, firstRow = 1): { at: Map<T, Placement>, tracks: string[] } {
	const at = new Map<T, Placement>()
	const tracks: string[] = []
	let line = firstRow
	for (const row of rows) {
		const stacked = row.some((c) => c.items.length > 1)
		let col = 1
		for (const cell of row) {
			cell.items.forEach((it, i) => {
				at.set(it.item, {
					column: `${col} / span ${cell.width}`,
					row: cell.items.length > 1 ? String(line + i) : stacked ? `${line} / span 2` : String(line),
				})
			})
			col += cell.width
		}
		tracks.push(...(stacked ? ['min-content', '1fr'] : ['auto']))
		line += stacked ? 2 : 1
	}
	return { at, tracks }
}

/**
 * Columns for an inner width.
 *
 * @param width inner width of the board in pixels
 */
export const columnsFor = (width: number): number => width >= 860 ? 3 : width >= 560 ? 2 : 1
