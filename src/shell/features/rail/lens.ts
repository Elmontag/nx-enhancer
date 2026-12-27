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

/** Asks the design. */
function read() {
	wanted.value = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nxe-lens-zoom')) >= 1
}

let watching = false

/** Whether the design in use has a lens. */
export function useLens() {
	read()
	if (!watching) {
		watching = true
		window.addEventListener(THEME_EVENT, read)
	}
	return readonly(wanted)
}
