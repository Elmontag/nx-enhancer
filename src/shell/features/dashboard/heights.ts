/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { Row } from './grid'

import { getCurrentUser } from '@nextcloud/auth'
import { shorten } from '@/shared/shorten'

/**
 * Keeps the place of every row free while its cards still load, so nothing moves on the start
 * page. A row reserves the height it had last time (any widget, whatever it shows); once all
 * cards are there the row is as high as its content again. Kept in the browser: numbers only,
 * gone after logging out (features/logout.ts forgets every key with "nxe-").
 */
const NAME = 'nxe-rows'
/** Rows remembered; the oldest go first. */
const MAX_ROWS = 80
/** All cards count as loaded when nothing changed for this long … */
const QUIET_MS = 700
/** … and in any case after this time. */
const LATEST_MS = 12_000
/** Heights of rows never seen before: with a medium card, else three small ones. */
const GUESS = { m: 220, s: 420 }
/** What cards show while they load, ours and those of other apps. */
const LOADING = '.loading-icon, .icon-loading, .icon-loading-small, [aria-busy="true"]'

type Tracks = number[]

/**
 * Name of a row: its cards with their sizes, for this window width and account.
 *
 * @param row the cells
 * @param id id of a card
 */
export function rowKey<T>(row: Row<T>, id: (item: T) => string): string {
	return shorten([getCurrentUser()?.uid ?? '', window.innerWidth, ...row.map((c) => c.width + c.items.map((x) => x.size + id(x.item)).join('+'))].join('|'))
}

/**
 * Name of the header: what stands in it (next event, Quick capture, Today) arrives late as well.
 *
 * @param tab open tab, only administrators have two
 */
export function headKey(tab: string): string {
	return shorten([getCurrentUser()?.uid ?? '', window.innerWidth, 'head', tab].join('|'))
}

/**
 * Tracks of the grid with the reserved heights as their least height.
 *
 * @param tracks tracks as place() returns them
 * @param least height for each track, 0 = none
 */
export function reserve(tracks: string[], least: Tracks): string[] {
	return tracks.map((t, i) => least[i] ? `minmax(${least[i]}px, ${t})` : t)
}

/**
 * Height for a row that was never shown here.
 *
 * @param row the cells
 */
export function guess<T>(row: Row<T>): Tracks {
	const sizes = row.flatMap((c) => c.items.map((x) => x.size))
	const px = sizes.some((s) => s === 'm' || s === 'l') ? GUESS.m : GUESS.s
	return row.some((c) => c.items.length > 1) ? [0, px] : [px]
}

/** All remembered rows, empty when there is nothing or it is not readable. */
function read(): Record<string, Tracks> {
	try {
		const all = JSON.parse(localStorage.getItem(NAME) ?? '{}') as unknown
		return all && typeof all === 'object' && !Array.isArray(all) ? all as Record<string, Tracks> : {}
	} catch {
		return {}
	}
}

/**
 * What was remembered for a row, null when it is not there or makes no sense.
 *
 * @param key rowKey()
 * @param count number of tracks of the row
 */
export function recallRow(key: string, count: number): Tracks | null {
	const px = read()[key]
	return Array.isArray(px) && px.length === count && px.every((n) => Number.isFinite(n) && n >= 0 && n < 4000) ? px : null
}

/**
 * Remembers rows, newest last.
 *
 * @param rows heights by rowKey()
 */
export function rememberRows(rows: Record<string, Tracks>): void {
	try {
		const all = read()
		for (const [k, px] of Object.entries(rows)) {
			delete all[k]
			all[k] = px
		}
		localStorage.setItem(NAME, JSON.stringify(Object.fromEntries(Object.entries(all).slice(-MAX_ROWS))))
	} catch {
		// storage full or not available: rows grow with their content as before
	}
}

/**
 * Whether a card still waits for its content: it says so, or there is nothing in it yet.
 *
 * @param card the card
 */
export function isLoading(card: HTMLElement): boolean {
	const body = card.querySelector('.panel--content')
	return !body || !!body.querySelector(LOADING) || (!body.textContent?.trim() && !body.querySelector('img, svg, input, textarea, canvas'))
}

/**
 * Reports once when all cards are loaded.
 *
 * @param box the grid
 * @param cards the visible cards
 * @param done called once
 */
export function whenLoaded(box: HTMLElement, cards: () => HTMLElement[], done: () => void): void {
	const latest = performance.now() + LATEST_MS
	let changed = performance.now()
	const observer = new MutationObserver(() => { changed = performance.now() })
	observer.observe(box, { childList: true, subtree: true })
	const timer = window.setInterval(() => {
		const now = performance.now()
		if (now < latest && (now - changed < QUIET_MS || document.readyState !== 'complete' || cards().some(isLoading))) {
			return
		}
		window.clearInterval(timer)
		observer.disconnect()
		done()
	}, 150)
}
