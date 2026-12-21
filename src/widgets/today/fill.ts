/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/** Height of a lane, plain and with room for time and place. */
export const LANE = 40
export const TALL_LANE = 60
/** Room above the first lane for the hour labels. */
export const HEAD = 34
/** The bar is never lower than this. */
export const BASE = 112
/** A heading of a list below the bar, one of its rows, the space before a list. */
export const TITLE = 22
export const ROW = 40
export const GAP = 12

/** What fits into the card: lane height, height of the bar, rows of "Next" and "Tomorrow". */
export interface Fill {
	lane: number
	tall: boolean
	ribbon: number
	next: number
	tomorrow: number
}

/**
 * Height of the bar when the card has no room to spare.
 *
 * @param lanes lanes of the bar
 */
export const baseHeight = (lanes: number): number => Math.max(BASE, HEAD + lanes * LANE)

/**
 * Splits the space below the all-day line. The bar grows first, until time and place fit
 * into its events; what is left goes to "Next" and then to "Tomorrow", only in whole rows.
 * Without spare room everything stays as it was: the plain bar.
 *
 * @param space height of the space in pixels
 * @param lanes lanes of the bar
 * @param counts events there are for each list
 * @param counts.next events later today
 * @param counts.tomorrow events tomorrow
 */
export function fill(space: number, lanes: number, counts: { next: number, tomorrow: number }): Fill {
	const tallRibbon = Math.max(BASE, HEAD + lanes * TALL_LANE)
	if (space < tallRibbon) {
		return { lane: LANE, tall: false, ribbon: baseHeight(lanes), next: 0, tomorrow: 0 }
	}
	let rest = space - tallRibbon
	const rows = (count: number) => Math.max(0, Math.min(count, Math.floor((rest - GAP - TITLE) / ROW)))
	const next = rows(counts.next)
	if (next > 0) {
		rest -= GAP + TITLE + next * ROW
	}
	// tomorrow only once today is complete: a list cut short would hide what comes first
	const tomorrow = next === counts.next ? rows(counts.tomorrow) : 0
	return { lane: TALL_LANE, tall: true, ribbon: tallRibbon, next, tomorrow }
}
