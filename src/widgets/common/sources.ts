/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * Public APIs of other apps, each used only when the app is enabled for the person
 * (see context.hasApp). Everything runs with the person's own session and rights.
 */

import { generateUrl } from '@nextcloud/router'
import { uid } from './context'
import { dav, encodePath, ocs } from '@/shared/api'
import { safeUrl } from '@/shared/url'

/** Widgets on the page share an answer this long; after that, the next refresh asks again. */
const SHARE_MS = 20_000
const once = new Map<string, { at: number, p: Promise<unknown> }>()
/**
 * One request for all widgets that need the same data at the same time; failed requests
 * are tried again next time.
 *
 * @param key cache key
 * @param fn loader
 */
export function shared<T>(key: string, fn: () => Promise<T>): Promise<T> {
	const known = once.get(key)
	if (known && Date.now() - known.at < SHARE_MS) {
		return known.p as Promise<T>
	}
	const p = fn().catch((e) => {
		if (once.get(key)?.p === p) {
			once.delete(key)
		}
		throw e
	})
	once.set(key, { at: Date.now(), p })
	return p
}
/**
 * Forgets cached results, e.g. after something was created.
 *
 * @param keys keys to forget
 */
export const forget = (...keys: string[]) => keys.forEach((k) => once.delete(k))
/** Forgets everything, so a refresh asked for by the person shows the current state. */
export function forgetAll(): void {
	once.clear()
}

// ---------------------------------------------------------------- Talk
export interface Room { token: string, name: string, hasCall: boolean, unread: number, mention: boolean, oneToOne: boolean, last: { id: number, actor: string, text: string } | null, href: string }

/** Conversations of the person. @nc-compat 34-35: Talk OCS API v4 */
export function rooms(): Promise<Room[]> {
	return shared('rooms', async () => {
		const d = await ocs<Array<Record<string, unknown>>>('GET', 'apps/spreed/api/v4/room')
		return (Array.isArray(d) ? d : []).filter((r) => typeof r.token === 'string' && /^[a-z0-9]{4,32}$/i.test(r.token as string)).map((r) => {
			const lm = r.lastMessage as Record<string, unknown> | undefined
			const params = (lm?.messageParameters ?? {}) as Record<string, { name?: unknown }>
			const msg = String(lm?.message ?? '').replace(/\{([a-z0-9-]+)\}/gi, (_m, k: string) => String(params[k]?.name ?? '…'))
			return {
				token: r.token as string,
				name: String(r.displayName ?? ''),
				hasCall: r.hasCall === true,
				unread: Number(r.unreadMessages) || 0,
				mention: r.unreadMention === true,
				oneToOne: Number(r.type) === 1,
				last: lm && Number.isInteger(lm.id) ? { id: lm.id as number, actor: String(lm.actorDisplayName ?? ''), text: msg.slice(0, 160) } : null,
				href: generateUrl('/call/{token}', { token: r.token as string }),
			}
		})
	})
}
/**
 * Marks a conversation as read.
 *
 * @param r the conversation
 */
export function markRead(r: Room): Promise<unknown> {
	return ocs('POST', `apps/spreed/api/v1/chat/${encodeURIComponent(r.token)}/read`, r.last ? { lastReadMessage: r.last.id } : {})
}

// ---------------------------------------------------------------- Forms
export interface OpenForm { hash: string, title: string, owner: string, expires: Date | null, href: string }

/** Forms shared with the person that are open and not answered yet. @nc-compat 34-35: Forms OCS API v3 */
export async function openForms(): Promise<OpenForm[]> {
	const shared = await ocs<Array<Record<string, unknown>>>('GET', 'apps/forms/api/v3/forms?type=shared')
	const now = Date.now()
	const ids = (Array.isArray(shared) ? shared : []).filter((f) => Number.isInteger(f.id) && (!f.expires || Number(f.expires) * 1000 > now)).slice(0, 5)
	const full = await Promise.all(ids.map((f) => ocs<Record<string, unknown>>('GET', `apps/forms/api/v3/forms/${f.id as number}`).catch(() => null)))
	return full.filter((f): f is Record<string, unknown> => !!f && f.canSubmit === true && Number(f.state ?? 0) === 0 && typeof f.hash === 'string' && /^[a-z0-9]{8,64}$/i.test(f.hash))
		.map((f) => ({
			hash: f.hash as string,
			title: String(f.title ?? ''),
			owner: String(f.ownerDisplayName ?? ''),
			expires: Number(f.expires) > 0 ? new Date(Number(f.expires) * 1000) : null,
			href: generateUrl('/apps/forms/{hash}', { hash: f.hash as string }),
		}))
}

// ---------------------------------------------------------------- Dashboard widget items of other apps
export interface WidgetItem { id: string, title: string, sub: string, href: string | null, icon: string | null, since: number }

// @nc-compat 34-35: dashboard API v1/v2 widget-items
/**
 * Items of other apps' dashboard widgets (generic: any app that offers the item API).
 *
 * @param widget widget id
 * @param limit most items
 */
export async function widgetItems(widget: string, limit = 7): Promise<WidgetItem[]> {
	const get = (v: 'v1' | 'v2') => ocs<Record<string, unknown>>('GET', `apps/dashboard/api/${v}/widget-items?widgets[]=${encodeURIComponent(widget)}&limit=${limit}`)
	let d = await get('v2')
	if (!d?.[widget]) {
		// v2 leaves out widgets that only know the first version of the API, e.g. Notes
		d = await get('v1')
	}
	const raw = d?.[widget] as { items?: unknown } | unknown[] | undefined
	const items = (Array.isArray(raw) ? raw : Array.isArray((raw as { items?: unknown })?.items) ? (raw as { items: unknown[] }).items : []) as Array<Record<string, unknown>>
	return items.map((i, n) => ({
		id: String(i.sinceId ?? n),
		title: String(i.title ?? '').slice(0, 300),
		sub: String(i.subtitle ?? '').replace(/\u2003/g, ' · ').slice(0, 300),
		href: safeUrl(i.link, false),
		icon: safeUrl(i.iconUrl, true),
		since: Number(i.sinceId) || 0,
	})).filter((i) => i.title)
}

// ---------------------------------------------------------------- Files
export interface Favorite { name: string, path: string, dir: boolean, id: number, count: number, mime: string, href: string }

/** The person's favorite files and folders. */
export async function favorites(): Promise<Favorite[]> {
	const body = '<?xml version="1.0"?><oc:filter-files xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns" xmlns:nc="http://nextcloud.org/ns"><d:prop><d:resourcetype/><oc:fileid/><nc:contained-file-count/><d:getcontenttype/></d:prop><oc:filter-rules><oc:favorite>1</oc:favorite></oc:filter-rules></oc:filter-files>'
	const r = await dav('REPORT', '/files/' + encodePath(uid()) + '/', body, { 'Content-Type': 'application/xml' })
	const doc = new DOMParser().parseFromString(r.text, 'application/xml')
	return [...doc.getElementsByTagNameNS('DAV:', 'response')].map((res) => {
		const get = (ns: string, n: string) => res.getElementsByTagNameNS(ns, n)[0]?.textContent ?? ''
		const path = decodeURIComponent(get('DAV:', 'href')).replace(/^.*?\/remote\.php\/dav\/files\/[^/]+/, '').replace(/\/$/, '')
		const dir = res.getElementsByTagNameNS('DAV:', 'collection').length > 0
		const id = Number(get('http://owncloud.org/ns', 'fileid'))
		return {
			name: path.split('/').pop() ?? '',
			path,
			dir,
			id,
			count: Number(get('http://nextcloud.org/ns', 'contained-file-count')) || 0,
			mime: get('DAV:', 'getcontenttype'),
			href: dir ? generateUrl('/apps/files/files?dir={dir}', { dir: path }) : generateUrl('/f/{id}', { id }),
		}
	}).filter((f) => f.name && Number.isInteger(f.id))
}

// ---------------------------------------------------------------- local, per device
/**
 * Small values remembered on this device only (what was seen, hidden).
 *
 * @param key storage key below nxenhancer.
 * @param fallback value when nothing is stored
 */
export function local<T>(key: string, fallback: T): { get: () => T, set: (v: T) => void } {
	const k = 'nxenhancer.' + key
	return {
		get: () => {
			try {
				const v = localStorage.getItem(k)
				return v === null ? fallback : JSON.parse(v) as T
			} catch {
				return fallback
			}
		},
		set: (v: T) => {
			try {
				localStorage.setItem(k, JSON.stringify(v))
			} catch {
				// private mode
			}
		},
	}
}
