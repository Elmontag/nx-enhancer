/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { ref } from 'vue'
import { ocs } from '@/shared/api'

export type Background = '' | 'image' | 'color' | 'none'
const KINDS: Background[] = ['', 'image', 'color', 'none']

/** Which background counts right now; '' is the scene of the template. */
export const background = ref<Background>('')

/**
 * Writes the answer into the element the theme templates read (see lib/Service/BackgroundChoice.php).
 *
 * @param kind what counts
 */
export function applyBackground(kind: Background): void {
	background.value = kind
	let meta = document.head.querySelector<HTMLMetaElement>('meta[name="theme-bg"]')
	if (!kind) {
		meta?.remove()
		return
	}
	if (!meta) {
		meta = document.createElement('meta')
		meta.name = 'theme-bg'
		document.head.appendChild(meta)
	}
	meta.content = kind
}

/**
 * Nextcloud's appearance pages change the background without loading the page again. They
 * then replace their theme stylesheets; that is the moment to ask which background counts.
 */
export function followBackground(): void {
	let timer: ReturnType<typeof setTimeout> | undefined
	const ask = () => {
		clearTimeout(timer)
		timer = setTimeout(async () => {
			try {
				const d = await ocs<{ background?: Background }>('GET', 'apps/nxenhancer/api/v1/user/background')
				if (d && KINDS.includes(d.background ?? '')) {
					applyBackground(d.background ?? '')
				}
			} catch {
				// the next page load shows the right one
			}
		}, 250)
	}
	// @nc-compat 34-35: refreshStyles() of the theming app clones link[rel=stylesheet] with /apps/theming/theme/ in the address
	const isTheme = (x: Node) => x instanceof HTMLLinkElement && x.rel === 'stylesheet' && /\/apps\/theming\/theme\//.test(x.href)
	new MutationObserver((list) => {
		if (list.some((m) => [...m.addedNodes, ...m.removedNodes].some(isTheme) || (m.type === 'attributes' && isTheme(m.target)))) {
			ask()
		}
	}).observe(document.head, { childList: true, subtree: true, attributes: true, attributeFilter: ['href'] })
}
