/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { readonly, ref } from 'vue'
import { THEME_EVENT } from '@/shared/marks'

/**
 * Designs may ask for a lens over the rail by setting --nxe-lens-zoom (and --nxe-lens-over, how far
 * it reaches beyond an item). Without the value there is no lens and nothing is rendered for it.
 */
const wanted = ref(false)
/** Likewise --nxe-rail-names: tag shows app names as a label beside the icon instead of unfolding it. */
const tags = ref(false)

/** Asks the design. */
function read() {
	const style = getComputedStyle(document.documentElement)
	wanted.value = parseFloat(style.getPropertyValue('--nxe-lens-zoom')) >= 1
	tags.value = style.getPropertyValue('--nxe-rail-names').trim() === 'tag'
}

let watching = false

/** Keeps up with the design in use. */
function watchDesign() {
	read()
	if (!watching) {
		watching = true
		window.addEventListener(THEME_EVENT, read)
	}
}

/** Whether the design in use has a lens. */
export function useLens() {
	watchDesign()
	return readonly(wanted)
}

/** Whether the design in use wants app names as labels. */
export function useTags() {
	watchDesign()
	return readonly(tags)
}
