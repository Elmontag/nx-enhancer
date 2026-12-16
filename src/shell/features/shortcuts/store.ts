/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { Shortcut, ShortcutIcon } from '@/shared/types'

import { computed, reactive } from 'vue'
import { guessIcon } from './icons'
import { savePrefs } from '@/shared/prefs'
import { SHORTCUT_ICONS } from '@/shared/types'
import { appOf, isExternal, safeUrl } from '@/shared/url'

export const MAX_SHORTCUTS = 50

/**
 * Removes everything that is not a page of this instance and strips one-time tokens.
 *
 * @param loc
 */
export function currentPage(loc: Location = window.location): string {
	const u = new URL(loc.href)
	for (const k of ['requesttoken', 'token', 'nxe']) {
		u.searchParams.delete(k)
	}
	return u.pathname + u.search + u.hash
}

/**
 * "Files - Nextcloud" → "Files"; keeps names with dashes in them intact.
 *
 * @param title
 */
export function pageTitle(title: string = document.title): string {
	const parts = title.split(' - ')
	return (parts.length > 1 ? parts.slice(0, -1).join(' - ') : title).trim().slice(0, 80) || '…'
}

/**
 *
 * @param list
 * @param shared
 */
function clean(list: Shortcut[], shared: boolean): Shortcut[] {
	return list.filter((s) => s && typeof s.id === 'string' && typeof s.title === 'string' && safeUrl(s.url, !shared))
		.map((s) => ({ ...s, icon: (SHORTCUT_ICONS as readonly string[]).includes(s.icon) ? s.icon : 'link', image: shared && /^[a-f0-9]{32}$/.test(s.image ?? '') ? s.image : '', tint: s.tint === true, shared }))
}

export type ShortcutStore = ReturnType<typeof createShortcutStore>

/**
 * Personal shortcuts (any page of this instance) plus shortcuts the administration
 * shares with the person's groups. Shared ones are read-only here.
 *
 * @param own
 * @param shared
 * @param save
 */
export function createShortcutStore(own: Shortcut[], shared: Shortcut[], save = savePrefs) {
	const s = reactive({ own: clean(own, false), shared: clean(shared, true) })
	const all = computed(() => [...s.shared, ...s.own])

	/**
	 *
	 */
	function persist() {
		return save({ shortcuts: s.own.map(({ id, title, url, icon }) => ({ id, title, url, icon })) })
	}
	const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)

	return {
		state: s,
		all,
		has: (url: string) => s.own.some((x) => x.url === url),
		canAdd: computed(() => s.own.length < MAX_SHORTCUTS),
		add(url: string, title: string, icon?: ShortcutIcon) {
			if (s.own.length >= MAX_SHORTCUTS || s.own.some((x) => x.url === url) || !safeUrl(url, true)) {
				return Promise.resolve(false)
			}
			s.own.push({ id: newId(), url, title: title.slice(0, 80), icon: icon ?? guessIcon(appOf(url)), shared: false })
			return persist().then(() => true)
		},
		remove(id: string) {
			s.own = s.own.filter((x) => x.id !== id)
			return persist()
		},
		rename(id: string, title: string) {
			const x = s.own.find((y) => y.id === id)
			if (x && title.trim()) {
				x.title = title.trim().slice(0, 80)
				return persist()
			}
			return Promise.resolve()
		},
		setIcon(id: string, icon: ShortcutIcon) {
			const x = s.own.find((y) => y.id === id)
			if (x) {
				x.icon = icon
				return persist()
			}
			return Promise.resolve()
		},
		move(id: string, to: number) {
			const x = s.own.find((y) => y.id === id)
			if (!x) {
				return Promise.resolve()
			}
			const rest = s.own.filter((y) => y.id !== id)
			rest.splice(Math.max(0, Math.min(to, rest.length)), 0, x)
			s.own = rest
			return persist()
		},
		external: (sc: Shortcut) => isExternal(sc.url),
	}
}
