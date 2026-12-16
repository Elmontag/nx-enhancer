/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { ocs } from '@/shared/api'
import { isExternal, safeUrl } from '@/shared/url'

export interface Hit {
	title: string
	sub: string
	href: string
	thumb: string | null
	external: boolean
}

export interface Group {
	id: string
	name: string
	hits: Hit[]
}

interface Provider { id: string, name: string, order?: number }
interface Entry { title?: unknown, subline?: unknown, resourceUrl?: unknown, thumbnailUrl?: unknown }

let providers: Promise<Provider[]> | null = null

/**
 * Nextcloud's unified search, generic over every provider any installed app offers
 * (optionally limited by the administrator). Results are plain data: titles become
 * text, URLs are checked, thumbnails only load from this instance.
 *
 * @param allowed
 */
export function loadProviders(allowed: string[]): Promise<Provider[]> {
	if (!providers) {
		providers = ocs<Provider[]>('GET', 'search/providers')
			.then((list) => (Array.isArray(list) ? list : [])
				.filter((p) => p && typeof p.id === 'string' && (!allowed.length || allowed.includes(p.id)))
				.sort((a, b) => (a.order ?? 0) - (b.order ?? 0)))
			.catch((e) => {
				providers = null
				throw e
			})
	}
	return providers
}

/**
 *
 * @param e
 */
export function toHit(e: Entry): Hit | null {
	const href = safeUrl(e.resourceUrl, false)
	if (!href) {
		return null
	}
	return {
		title: String(e.title ?? '').slice(0, 300),
		sub: String(e.subline ?? '').slice(0, 300),
		href,
		thumb: safeUrl(e.thumbnailUrl, true),
		external: isExternal(href),
	}
}

/**
 * Queries all providers in parallel; groups arrive one by one through onGroup.
 *
 * @param term
 * @param allowed
 * @param signal
 * @param onGroup
 */
export async function search(term: string, allowed: string[], signal: AbortSignal, onGroup: (g: Group) => void): Promise<void> {
	const list = await loadProviders(allowed)
	await Promise.all(list.map(async (p) => {
		try {
			const d = await ocs<{ name?: string, entries?: Entry[] }>('GET', `search/providers/${encodeURIComponent(p.id)}/search?limit=5&term=${encodeURIComponent(term)}`, undefined, signal)
			const hits = (d?.entries ?? []).map(toHit).filter((h): h is Hit => !!h).slice(0, 5)
			if (hits.length && !signal.aborted) {
				onGroup({ id: p.id, name: String(d?.name || p.name || p.id), hits })
			}
		} catch {
			// one provider failing must not hide the others
		}
	}))
}
