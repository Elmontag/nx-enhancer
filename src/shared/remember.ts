/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { getCurrentUser } from '@nextcloud/auth'

/**
 * What the start page showed last, so it stands at once when the person comes back to it; the
 * current state is loaded behind it. Kept in the session storage: only in this tab, gone when
 * the tab closes, on logout (features/logout.ts) and when the session has ended (Nextcloud clears
 * the storage as soon as a page notices, src/login.ts does on the login page).
 */
const NAME = 'nxe-seen:'
const MAX_AGE = 12 * 60 * 60 * 1000
/** A single answer larger than this is not worth the space. */
const MAX_CHARS = 200_000

const prefix = () => NAME + (getCurrentUser()?.uid ?? '') + ':'
let cleaned = false
let opened = false

/** Another account may have used this tab without a proper logout: its answers go. */
function clean(): void {
	if (cleaned) {
		return
	}
	cleaned = true
	const mine = prefix()
	Object.keys(sessionStorage).filter((k) => k.startsWith(NAME) && !k.startsWith(mine)).forEach((k) => sessionStorage.removeItem(k))
}

/**
 * Whether this page may still write. Its mark goes with everything else when the storage is
 * cleared; a page that is about to leave must not put its content back after that.
 */
function open(): boolean {
	const mark = prefix() + '@open'
	if (!opened) {
		opened = true
		sessionStorage.setItem(mark, '1')
	}
	return sessionStorage.getItem(mark) !== null
}

/**
 * JSON that keeps dates.
 *
 * @param value plain data
 */
export function freeze(value: unknown): string {
	return JSON.stringify(value, function(this: Record<string, unknown>, k, v) {
		// Date.toJSON has already run on v, the original is still at the owner
		const raw = this[k]
		return raw instanceof Date ? { $date: raw.getTime() } : v
	}) ?? 'null'
}

/**
 * The way back.
 *
 * @param text result of freeze()
 */
export function thaw<T>(text: string): T {
	return JSON.parse(text, (_k, v) => (v && typeof v === 'object' && Object.keys(v).length === 1 && '$date' in v) ? new Date(v.$date ?? NaN) : v) as T
}

/**
 * What was remembered, null when there is nothing, it is too old or not readable.
 *
 * @param key name of the data
 */
export function recall<T>(key: string): T | null {
	try {
		clean()
		open()
		const saved = thaw<{ at?: unknown, value?: T } | null>(sessionStorage.getItem(prefix() + key) ?? 'null')
		const age = Date.now() - Number(saved?.at)
		return age >= 0 && age < MAX_AGE ? saved?.value ?? null : null
	} catch {
		return null
	}
}

/**
 * Remembers data for the next visit.
 *
 * @param key name of the data
 * @param value plain data; null forgets it
 */
export function remember(key: string, value: unknown): void {
	try {
		if (!open()) {
			return
		}
		const text = value === null ? '' : freeze({ at: Date.now(), value })
		if (text && text.length <= MAX_CHARS) {
			sessionStorage.setItem(prefix() + key, text)
		} else {
			sessionStorage.removeItem(prefix() + key)
		}
	} catch {
		// storage full or not available: the page loads as before
	}
}
