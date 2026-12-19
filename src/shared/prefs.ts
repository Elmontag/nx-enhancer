/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { UserPatch } from './types'

import { getRequestToken } from '@nextcloud/auth'
import { generateOcsUrl } from '@nextcloud/router'
import { ocs } from './api'

const PATH = 'apps/nxenhancer/api/v1/user/config'

let pending: UserPatch = {}
let waiting: Array<{ resolve: () => void, reject: (e: unknown) => void }> = []
let timer: ReturnType<typeof setTimeout> | undefined
let chain: Promise<unknown> = Promise.resolve()

/**
 * Saves personal values (own account only). Calls within a short time are merged
 * into one request; every returned promise settles once that request finished.
 *
 * @param patch
 * @param delay
 */
export function savePrefs(patch: UserPatch, delay = 400): Promise<void> {
	pending = { ...pending, ...patch }
	clearTimeout(timer)
	const done = new Promise<void>((resolve, reject) => waiting.push({ resolve, reject }))
	timer = setTimeout(flush, delay)
	return done
}

/**
 *
 */
function flush(): void {
	const body = pending
	const batch = waiting
	pending = {}
	waiting = []
	chain = chain.catch(() => undefined).then(() => ocs('PUT', PATH, { values: body }))
		.then(() => batch.forEach((w) => w.resolve()), (e) => batch.forEach((w) => w.reject(e)))
}

/**
 * Sends what is waiting now and settles once the server has it (also when nothing waits).
 * Logging out calls this first: after it, the session is gone and a late request would fail.
 */
export function flushPrefs(): Promise<void> {
	if (Object.keys(pending).length) {
		clearTimeout(timer)
		const done = new Promise<void>((resolve, reject) => waiting.push({ resolve, reject }))
		flush()
		return chain.then(() => done)
	}
	return chain.then(() => undefined, () => undefined)
}

/**
 * Leaving the page (navigating, closing the tab) must not lose a pending change:
 * send it with keepalive, which outlives the page.
 */
function flushOnLeave(): void {
	if (!Object.keys(pending).length) {
		return
	}
	clearTimeout(timer)
	const body = JSON.stringify({ values: pending })
	pending = {}
	const batch = waiting
	waiting = []
	try {
		fetch(generateOcsUrl(PATH), {
			method: 'PUT',
			keepalive: true,
			credentials: 'same-origin',
			headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'OCS-APIRequest': 'true', requesttoken: getRequestToken() ?? '' },
			body,
		}).then(() => batch.forEach((w) => w.resolve()), (e) => batch.forEach((w) => w.reject(e)))
	} catch (e) {
		batch.forEach((w) => w.reject(e))
	}
}
if (typeof window !== 'undefined') {
	window.addEventListener('pagehide', flushOnLeave)
}

/**
 *
 */
export function loadPrefs<T>(): Promise<{ values: T, writable: string[], locked: string[] }> {
	return ocs('GET', PATH)
}

/**
 *
 */
export function resetPrefs(): Promise<unknown> {
	return ocs('DELETE', PATH)
}
