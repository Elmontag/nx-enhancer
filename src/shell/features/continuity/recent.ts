/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * "Continue where you left off", across devices: the pages a person looked at last
 * (path, title, app, which kind of device), stored in their own settings through a
 * small endpoint that merges on the server, so two devices never overwrite each other.
 */

import type { Device, RecentPage } from '@/shared/types'

import { currentPage, pageTitle } from '../shortcuts/store'
import { ocs } from '@/shared/api'
import { appOf } from '@/shared/url'

const PATH = 'apps/nxenhancer/api/v1/user/recent'
const SETTLE_MS = 4000

/**
 *
 * @param w
 * @param h
 * @param coarse
 */
export function deviceKind(w = window.innerWidth, h = window.innerHeight, coarse = matchMedia('(pointer: coarse)').matches): Device {
	if (!coarse) {
		return 'desktop'
	}
	return Math.min(w, h) < 600 ? 'phone' : 'tablet'
}

/** What may stay of a query; the same list as RecentController::KEEP. */
const KEEP = ['dir', 'fileid', 'openfile', 'opendetails', 'view']

/**
 * The address without what somebody typed: apps put search terms or a whole prepared
 * mail into the query. Only the folder and the open file stay. The server does the same.
 *
 * @param path
 */
export function trimmedPath(path: string): string {
	const u = new URL(path, 'https://x.invalid')
	for (const k of [...u.searchParams.keys()]) {
		if (!KEEP.includes(k)) {
			u.searchParams.delete(k)
		}
	}
	return u.pathname + u.search + u.hash.replace(/\?.*$/, '')
}

/**
 * Pages worth remembering: real pages of an app, not settings, not the dashboard, not a search.
 *
 * @param path
 */
export function worthKeeping(path: string): boolean {
	return /\/(index\.php\/)?(apps|f)\//.test(path) && !/\/apps\/(dashboard|nxenhancer|logout)(\/|$)/.test(path) && !/^[^?]*\/search([/?#]|$)|#.*\bsearch\b/.test(path) && path.length <= 1024
}

let timer: ReturnType<typeof setTimeout> | undefined
let last = ''

/**
 *
 */
function schedule() {
	clearTimeout(timer)
	timer = setTimeout(() => {
		const path = trimmedPath(currentPage())
		if (path === last || !worthKeeping(path) || document.hidden) {
			return
		}
		last = path
		ocs('POST', PATH, { path, title: pageTitle(), app: appOf(path) ?? '', device: deviceKind() }).catch(() => undefined)
	}, SETTLE_MS)
}

/** Watches the page: initial load, single-page navigation and title changes. */
export function trackRecent(): void {
	schedule()
	window.addEventListener('popstate', schedule)
	window.addEventListener('hashchange', schedule)
	const title = document.querySelector('title')
	if (title) {
		new MutationObserver(schedule).observe(title, { childList: true })
	}
}

/**
 *
 */
export async function loadRecent(): Promise<RecentPage[]> {
	const d = await ocs<{ pages?: RecentPage[] }>('GET', PATH)
	return Array.isArray(d?.pages) ? d.pages : []
}

/**
 *
 */
export function clearRecent(): Promise<unknown> {
	return ocs('DELETE', PATH)
}
