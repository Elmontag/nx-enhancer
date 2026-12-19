/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Logging out ends the session in the browser cleanly: settings changed a moment ago are saved,
 * the whole tab leaves (not only the stage frame over a playing page), media stops in every page
 * of this cloud, and short-lived state of this app is forgotten. Settings themselves live on the
 * server and are never lost here.
 */

import { flushPrefs } from '@/shared/prefs'

/**
 * Only what is short-lived goes: state of the playback and caches. Settings of the person are
 * never deleted here; they live in the person's settings on the server.
 */
const FORGET = [/^nxe-/, /^nxenhancer\.setupcheck$/]

/**
 * @param href address of a link
 */
export function isLogoutUrl(href: string | null): boolean {
	if (!href) {
		return false
	}
	try {
		const url = new URL(href, window.location.href)
		return url.origin === window.location.origin && /\/(index\.php\/)?logout$/.test(url.pathname)
	} catch {
		return false
	}
}

/** Forgets short-lived state and caches of this app in the browser; keeps every setting. */
export function forgetDevice(): void {
	for (const store of [localStorage, sessionStorage]) {
		try {
			const keys = Array.from({ length: store.length }, (_, i) => store.key(i) ?? '')
			for (const k of keys) {
				if (FORGET.some((re) => re.test(k))) {
					store.removeItem(k)
				}
			}
		} catch {
			// storage not available
		}
	}
}

/** the top window when it shows this cloud, else null */
function topSameOrigin(): Window | null {
	try {
		return window.top && window.top !== window && window.top.location.origin === window.location.origin ? window.top : null
	} catch {
		return null
	}
}

/**
 * Watches for the logout link, wherever it is (account menu, settings).
 *
 * @param onLogout ends playback and tells the other pages; called before the browser leaves
 */
export function watchLogout(onLogout: () => void): void {
	document.addEventListener('click', (e) => {
		const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
		if (!a || !isLogoutUrl(a.href)) {
			return
		}
		onLogout()
		forgetDevice()
		// settings changed a moment ago are saved first; then the whole tab leaves (in a frame,
		// the stage, only the frame would log out and the page below would go on playing)
		e.preventDefault()
		const target = topSameOrigin() ?? window
		const leave = () => { target.location.href = a.href }
		Promise.race([flushPrefs().catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 2000))]).then(leave, leave)
	}, true)
}
