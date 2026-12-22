/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

// Designs may let the mark of the chosen entry travel to the entry in use, in the navigation of every
// app as in our own bar. The last entry keeps `data-nxe-at` for a moment, so nothing jumps back on
// headings, on free space or when the pointer leaves briefly. Doing this in CSS needs :has(:hover),
// which made the browser restyle the page on every move of the pointer (measured: ten times the work).

const LIST = 'ul.app-navigation-list, .navigation-list'
const ENTRY = '.app-navigation-entry, .navigation-list__link'
export const HOLD_MS = 700

/** Marks the entry under the pointer (`data-nxe-at`) and its list (`data-nxe-held`). */
export function mountGlide() {
	let at: Element | null = null
	let list: Element | null = null
	let timer: ReturnType<typeof setTimeout> | undefined
	const mark = (entry: Element | null, of: Element | null) => {
		if (entry !== at) {
			at?.removeAttribute('data-nxe-at')
			entry?.setAttribute('data-nxe-at', '')
			at = entry
		}
		if (of !== list) {
			list?.removeAttribute('data-nxe-held')
			of?.setAttribute('data-nxe-held', '')
			list = of
		}
	}
	const release = () => {
		if (at && timer === undefined) {
			timer = setTimeout(() => {
				timer = undefined
				mark(null, null)
			}, HOLD_MS)
		}
	}
	document.addEventListener('pointerover', (e) => {
		if (e.pointerType !== 'mouse') {
			return
		}
		const entry = e.target instanceof Element ? e.target.closest(ENTRY) : null
		const of = entry?.closest(LIST) ?? null
		if (!of) {
			release()
			return
		}
		clearTimeout(timer)
		timer = undefined
		mark(entry, of)
	}, { passive: true })
	document.documentElement.addEventListener('pointerleave', release)
	document.documentElement.classList.add('nxe-glide')
}
