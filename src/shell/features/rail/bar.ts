/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { onBeforeUnmount, ref } from 'vue'

/**
 * Where the app bar sits. One rule for phones and tablets: it takes room from the direction
 * that has room to spare. Upright that is the height, so the bar lies at the bottom; on its
 * side it is the width, so the bar stands at the side. Narrow windows always get the bar at
 * the bottom; with a mouse (also on a touch laptop, whose main pointer is fine) the rail
 * stays as on the desktop. The same queries are in styles/_base.scss; a test keeps them in step.
 */
export const BOTTOM_QUERY = '(max-width: 640px), (pointer: coarse) and (orientation: portrait)'
export const TOUCH_SIDE_QUERY = '(pointer: coarse) and (orientation: landscape) and (min-width: 641px)'

export type Bar = 'desktop' | 'bottom' | 'side'

/** Width of one place in the bottom bar, height of one in the side bar, at least. */
export const MIN_PLACE = 72
export const SIDE_PLACE = 60
/** Places of the bar at most, "More" included: more would be a second app menu. */
export const MAX_PLACES = 8

/**
 * The bar for the matching queries.
 *
 * @param bottom BOTTOM_QUERY matches
 * @param side TOUCH_SIDE_QUERY matches
 */
export const barFor = (bottom: boolean, side: boolean): Bar => bottom ? 'bottom' : side ? 'side' : 'desktop'

/**
 * How many pinned apps the bar shows: as many as fit with "More", which always has its place.
 * The desktop rail shows them all and scrolls.
 *
 * @param bar where the bar is
 * @param length its length in pixels (width at the bottom, height at the side)
 * @param pinned pinned apps
 */
export function fitApps(bar: Bar, length: number, pinned: number): number {
	if (bar === 'desktop') {
		return pinned
	}
	const places = Math.min(MAX_PLACES, Math.floor(length / (bar === 'bottom' ? MIN_PLACE : SIDE_PLACE)))
	return Math.max(0, Math.min(pinned, places - 1))
}

const TEXT_INPUTS = /^(text|search|email|url|tel|password|number|date|datetime-local|month|time|week)$/

/**
 * Whether the focus is where a touch keyboard opens: a field to type in, not a checkbox or button.
 *
 * @param el the focused element
 */
export function bringsKeyboard(el: Element | null): boolean {
	if (!(el instanceof HTMLElement)) {
		return false
	}
	if (el.isContentEditable || el.getAttribute('role') === 'textbox') {
		return true
	}
	if (el instanceof HTMLTextAreaElement) {
		return !el.readOnly && !el.disabled
	}
	return el instanceof HTMLInputElement && TEXT_INPUTS.test(el.type) && !el.readOnly && !el.disabled
}

/**
 * The bar of this window, kept up to date when the device turns or the window changes.
 */
export function useBar() {
	const bottom = window.matchMedia(BOTTOM_QUERY)
	const side = window.matchMedia(TOUCH_SIDE_QUERY)
	const bar = ref<Bar>(barFor(bottom.matches, side.matches))
	const update = () => { bar.value = barFor(bottom.matches, side.matches) }
	bottom.addEventListener('change', update)
	side.addEventListener('change', update)
	onBeforeUnmount(() => {
		bottom.removeEventListener('change', update)
		side.removeEventListener('change', update)
	})
	return bar
}

/**
 * While a touch keyboard is open the bar at the bottom steps aside (class nxe-typing on the
 * root): the keyboard takes half the screen, the bar would take another 64 px of what is left.
 * Decided by the focus, which is certain, not by guessing from the size of the viewport.
 */
export function watchTyping(): () => void {
	const set = () => document.documentElement.classList.toggle('nxe-typing', bringsKeyboard(document.activeElement))
	// focusout fires before the next element has the focus
	const later = () => setTimeout(set, 0)
	document.addEventListener('focusin', set)
	document.addEventListener('focusout', later)
	return () => {
		document.removeEventListener('focusin', set)
		document.removeEventListener('focusout', later)
	}
}
