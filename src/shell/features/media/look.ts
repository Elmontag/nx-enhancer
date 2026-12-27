/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * The playing page stays loaded while the stage shows other apps. When someone changes the
 * design meanwhile (personal theme, background, a template, the colours of the instance), the
 * stage pages already have the new look, the playing page still has the old one. This copies
 * the look of a stage page to the playing page, without loading it anew.
 *
 * Only the parts that carry the look are copied, and only addresses of this cloud.
 */

import { syncMarks } from '@/shared/marks'

/** Stylesheets of the design: Nextcloud's themes and the theme of this app. */
const THEME_CSS = /\/apps\/(theming\/theme\/[a-z0-9-]+\.css|nxenhancer\/theme\.css)$/
/** Meta elements that only steer the look. */
const LOOK_META = ['theme-color', 'theme-bg', 'theme-edge'] as const
/** Flags of the app's meta element that only change the display (see _display.scss). */
const DISPLAY_FLAGS = ['large', 'labels'] as const
/** Old stylesheets stay until the new ones are loaded, at most this long, so nothing flashes. */
const SWAP_TIMEOUT = 4000

/**
 * Theme stylesheets of a document, in order, with the address checked.
 *
 * @param doc document of the playing page or of the stage page
 */
function themeLinks(doc: Document): HTMLLinkElement[] {
	return [...doc.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"][href]')].filter((l) => {
		try {
			const url = new URL(l.getAttribute('href') ?? '', window.location.href)
			return url.origin === window.location.origin && THEME_CSS.test(url.pathname)
		} catch {
			return false
		}
	})
}

/**
 * Same stylesheets in the same order with the same media.
 *
 * @param a links of one document
 * @param b links of the other
 */
function sameLinks(a: HTMLLinkElement[], b: HTMLLinkElement[]): boolean {
	return a.length === b.length && a.every((l, i) => l.href === b[i]?.href && l.media === b[i]?.media)
}

/**
 * Replaces the theme stylesheets of this page by those of the stage page.
 *
 * @param from links of the stage page
 */
function swapLinks(from: HTMLLinkElement[]) {
	const old = themeLinks(document)
	const anchor = old[0] ?? null
	const added = from.map((src) => {
		const link = document.createElement('link')
		link.rel = 'stylesheet'
		link.href = new URL(src.getAttribute('href') ?? '', window.location.href).href
		if (src.media) {
			link.media = src.media
		}
		if (src.className) {
			link.className = src.className
		}
		if (anchor?.parentNode) {
			anchor.parentNode.insertBefore(link, anchor)
		} else {
			document.head.appendChild(link)
		}
		return new Promise<void>((resolve) => {
			link.addEventListener('load', () => resolve(), { once: true })
			link.addEventListener('error', () => resolve(), { once: true })
		})
	})
	const timeout = new Promise<void>((resolve) => setTimeout(resolve, SWAP_TIMEOUT))
	void Promise.race([Promise.all(added), timeout]).then(() => old.forEach((l) => l.remove()))
}

/**
 * Nextcloud marks the active themes on body (data-themes, data-theme-<id>).
 *
 * @param from body of the stage page
 */
function copyThemeAttributes(from: HTMLElement) {
	const wanted = [...from.attributes].filter((a) => a.name === 'data-themes' || a.name.startsWith('data-theme-'))
	for (const a of [...document.body.attributes]) {
		if ((a.name === 'data-themes' || a.name.startsWith('data-theme-')) && !from.hasAttribute(a.name)) {
			document.body.removeAttribute(a.name)
		}
	}
	for (const a of wanted) {
		if (document.body.getAttribute(a.name) !== a.value) {
			document.body.setAttribute(a.name, a.value)
		}
	}
}

/**
 * Copies meta elements of the look; a missing one means "default", so it goes here too.
 *
 * @param from document of the stage page
 */
function copyMeta(from: Document) {
	for (const name of LOOK_META) {
		const src = from.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)
		let own = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)
		if (!src) {
			own?.remove()
			continue
		}
		if (!own) {
			own = document.createElement('meta')
			own.name = name
			document.head.appendChild(own)
		}
		if (own.content !== src.content) {
			own.content = src.content
		}
	}
	// Only the display flags: features need their scripts, which this page loaded with the old flags
	const own = document.querySelector<HTMLMetaElement>('meta[name="nxenhancer-shell"]')
	const src = from.querySelector<HTMLMetaElement>('meta[name="nxenhancer-shell"]')
	if (own && src) {
		const theirs = new Set(src.content.split(' '))
		const flags = own.content.split(' ').filter((f) => f && !(DISPLAY_FLAGS as readonly string[]).includes(f))
		const next = [...flags, ...DISPLAY_FLAGS.filter((f) => theirs.has(f))].join(' ')
		if (next !== own.content) {
			own.content = next
		}
	}
	syncMarks()
}

/**
 * Gives this page the look of the stage page. Safe to call often: changes nothing when the
 * look is the same.
 *
 * @param from document of the stage page (same origin)
 */
export function adoptLook(from: Document | null | undefined): void {
	if (!from?.body || from === document) {
		return
	}
	const theirs = themeLinks(from)
	// a page without theme stylesheets (an error page, a download) says nothing about the look
	if (theirs.length === 0) {
		return
	}
	if (!sameLinks(themeLinks(document), theirs)) {
		swapLinks(theirs)
	}
	copyThemeAttributes(from.body)
	copyMeta(from)
}
