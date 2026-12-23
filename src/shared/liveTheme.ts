/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { generateUrl } from '@nextcloud/router'
import { ocs } from './api'
import { syncMarks, THEME_EVENT } from './marks'

/**
 * Shows a saved design at once, without loading the page again: what lib/Listener/PageListener.php
 * writes into the head (stylesheet, "bare" flag, theme-bg) is brought up to date here.
 */

const LINK = 'link[rel="stylesheet"][href*="/apps/nxenhancer/theme.css"]'
const KINDS = ['image', 'color', 'none']

/**
 * The element the theme templates read for the background (see lib/Service/BackgroundChoice.php).
 *
 * @param kind '' for the scene of the template, else image, color or none
 */
export function setBackgroundMeta(kind: string): void {
	let meta = document.head.querySelector<HTMLMetaElement>('meta[name="theme-bg"]')
	if (!KINDS.includes(kind)) {
		meta?.remove()
		syncMarks()
		return
	}
	if (!meta) {
		meta = document.createElement('meta')
		meta.name = 'theme-bg'
		document.head.appendChild(meta)
	}
	meta.content = kind
	syncMarks()
}

/**
 * @param bare true without any design: Nextcloud's own background stays
 */
function setBare(bare: boolean): void {
	const meta = document.head.querySelector<HTMLMetaElement>('meta[name="nxenhancer-shell"]')
	if (meta) {
		const flags = new Set(meta.content.split(' ').filter(Boolean))
		if (bare) {
			flags.add('bare')
		} else {
			flags.delete('bare')
		}
		meta.content = [...flags].join(' ')
		syncMarks()
	}
}

/**
 * Loads the stylesheet as it is now and swaps it in once loaded, so nothing flickers.
 * Resolves when the page shows the new design; rejects if it could not be loaded.
 */
export async function refreshTheme(): Promise<void> {
	// any other value than the current version is answered uncached
	const href = generateUrl('/apps/nxenhancer/theme.css') + '?v=live-' + Date.now().toString(36)
	const css = await (await fetch(href, { credentials: 'same-origin' })).text()
	const old = [...document.head.querySelectorAll<HTMLLinkElement>(LINK)]
	if (css.trim() === '') {
		old.forEach((l) => l.remove())
		setBare(true)
		window.dispatchEvent(new Event(THEME_EVENT))
		return
	}
	const background = ocs<{ background?: string }>('GET', 'apps/nxenhancer/api/v1/user/background').catch(() => null)
	await new Promise<void>((resolve, reject) => {
		const link = document.createElement('link')
		link.rel = 'stylesheet'
		link.href = href
		link.onload = () => resolve()
		link.onerror = () => reject(new Error('theme.css'))
		// after the old ones: the same place in the cascade
		;(old.at(-1) ?? document.head.lastElementChild)?.after(link)
	})
	setBackgroundMeta((await background)?.background ?? '')
	setBare(false)
	old.forEach((l) => l.remove())
	window.dispatchEvent(new Event(THEME_EVENT))
}
