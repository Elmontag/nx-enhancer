/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Accepts only http(s) URLs; with sameOrigin only URLs of this instance.
 * Every URL that comes from data (apps, search results, notifications, …) goes through here.
 *
 * @param input
 * @param sameOrigin
 */
export function safeUrl(input: unknown, sameOrigin = true): string | null {
	if (typeof input !== 'string' || !input.trim()) {
		return null
	}
	try {
		const url = new URL(input.trim(), window.location.href)
		if (url.protocol !== 'https:' && url.protocol !== 'http:') {
			return null
		}
		if (sameOrigin && url.origin !== window.location.origin) {
			return null
		}
		return url.href
	} catch {
		return null
	}
}

/**
 *
 * @param href
 */
export function isExternal(href: string): boolean {
	try {
		return new URL(href, window.location.href).origin !== window.location.origin
	} catch {
		return true
	}
}

/**
 * Value for a CSS url(): only same-origin URLs, and every character that could
 * end the token is percent-encoded, so nothing can escape the declaration.
 *
 * @param input
 */
export function cssUrl(input: unknown): string | null {
	const url = safeUrl(input, true)
	if (!url) {
		return null
	}
	return 'url("' + url.replace(/["'\\\n\r\f()<>\s]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')) + '")'
}

/**
 * Path prefix that identifies an app in a URL (/apps/<id>/), or null.
 *
 * @param href
 */
export function appOf(href: string): string | null {
	try {
		const m = /\/apps\/([a-z0-9_.-]+)(?:\/|$)/.exec(new URL(href, window.location.href).pathname)
		return m?.[1] ?? null
	} catch {
		return null
	}
}
