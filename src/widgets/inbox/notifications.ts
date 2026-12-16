/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import axios from '@nextcloud/axios'
import { ocs } from '@/shared/api'
import { safeUrl } from '@/shared/url'

export interface Action { label: string, link: string, method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'WEB', primary: boolean }

export interface Notice {
	id: number
	app: string
	title: string
	message: string
	link: string | null
	icon: string | null
	time: Date | null
	actions: Action[]
}

interface Raw {
	notification_id?: unknown
	app?: unknown
	subject?: unknown
	message?: unknown
	link?: unknown
	icon?: unknown
	datetime?: unknown
	actions?: Array<{ label?: unknown, link?: unknown, type?: unknown, primary?: unknown }>
}

const METHODS = ['GET', 'POST', 'PUT', 'DELETE', 'WEB']

/**
 * Notifications of every app – generic: what an app wants from the user arrives here,
 * including the actions the app itself offers. Action URLs must point to this instance.
 *
 * @param n
 */
export function toNotice(n: Raw): Notice | null {
	const id = Number(n.notification_id)
	if (!Number.isInteger(id)) {
		return null
	}
	const actions: Action[] = []
	for (const a of n.actions ?? []) {
		const link = safeUrl(a.link, true)
		const method = String(a.type ?? '').toUpperCase()
		if (link && METHODS.includes(method) && typeof a.label === 'string') {
			actions.push({ label: a.label.slice(0, 60), link, method: method as Action['method'], primary: a.primary === true })
		}
	}
	return {
		id,
		app: String(n.app ?? ''),
		title: String(n.subject ?? '').slice(0, 300),
		message: String(n.message ?? '').slice(0, 500),
		link: safeUrl(n.link, false),
		icon: safeUrl(n.icon, true),
		time: typeof n.datetime === 'string' ? new Date(n.datetime) : null,
		actions: actions.slice(0, 2),
	}
}

/**
 *
 */
export async function list(): Promise<Notice[]> {
	const d = await ocs<Raw[]>('GET', 'apps/notifications/api/v2/notifications')
	return (Array.isArray(d) ? d : []).map(toNotice).filter((x): x is Notice => !!x)
}

/**
 *
 * @param id
 */
export function dismiss(id: number): Promise<unknown> {
	return ocs('DELETE', `apps/notifications/api/v2/notifications/${id}`)
}

/**
 *
 */
export function dismissAll(): Promise<unknown> {
	return ocs('DELETE', 'apps/notifications/api/v2/notifications')
}

/**
 * Runs an action the same way the notifications app does: a request with the user's session.
 *
 * @param a
 */
export async function run(a: Action): Promise<void> {
	if (a.method === 'WEB') {
		window.location.href = a.link
		return
	}
	await axios.request({ method: a.method, url: a.link, headers: { 'OCS-APIRequest': 'true' } })
}
