/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { panels } from './panels'

/**
 * Cards at the lower edge of the window. A card that is cut there, or that happens to end right
 * on the edge, looks like the end of the page. It runs out softly instead, as long as there is
 * more to scroll to.
 */

/** A card ending this close to the edge counts as cut. */
const NEAR = 10

/**
 * How much of a card is visible when it has to run out, else null.
 *
 * @param top top edge of the card in the window
 * @param height height of the card
 * @param view height of the window
 * @param below what is left to scroll
 */
export function cutOf(top: number, height: number, view: number, below: number): number | null {
	const seen = view - top
	return below > NEAR && seen > 0 && seen < height + NEAR ? Math.round(Math.min(seen, height)) : null
}

/**
 * Watches the scroll area and marks the cards.
 *
 * @param dash the dashboard
 * @return checks again, e.g. after cards moved
 */
export function mountCut(dash: HTMLElement): () => void {
	const area = dash.closest<HTMLElement>('#content, #content-vue') ?? dash
	let frame = 0
	const run = () => {
		frame = 0
		const box = area.getBoundingClientRect()
		const below = area.scrollHeight - area.clientHeight - area.scrollTop
		// read everything first, then write: no layout in between
		const cuts = panels().map((p) => {
			const r = p.getBoundingClientRect()
			return [p, r.height ? cutOf(r.top - box.top, r.height, area.clientHeight, below) : null] as const
		})
		for (const [p, cut] of cuts) {
			if (cut === null) {
				if (p.hasAttribute('data-nxe-cut')) {
					p.removeAttribute('data-nxe-cut')
					p.style.removeProperty('--nxe-cut')
				}
			} else {
				p.setAttribute('data-nxe-cut', '')
				p.style.setProperty('--nxe-cut', cut + 'px')
			}
		}
	}
	const check = () => { frame ||= requestAnimationFrame(run) }
	area.addEventListener('scroll', check, { passive: true })
	const size = new ResizeObserver(check)
	size.observe(area)
	size.observe(dash)
	return check
}
