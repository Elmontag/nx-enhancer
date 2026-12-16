/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { RailApp } from './state'
import type { ShellState } from '@/shared/types'

import { computed, reactive } from 'vue'
import { cleanApps } from './state'
import { savePrefs } from '@/shared/prefs'

const DEFAULT_PINNED = 8

export type AppsStore = ReturnType<typeof createAppsStore>

/**
 * Which apps sit in the rail and in which order. Personal choice, stored in the
 * user's own config; until the user arranges it, the administrator's default
 * (or the first apps of the navigation) is used.
 *
 * @param state
 * @param save
 */
export function createAppsStore(state: ShellState, save = savePrefs) {
	const apps = cleanApps(state.apps)
	const ids = new Set(apps.map((a) => a.id))
	const max = Math.max(3, Math.min(30, state.rail.max || 12))
	const start = state.rail.pinned.filter((id) => ids.has(id))
	const s = reactive({
		apps,
		pinned: (start.length ? start : apps.slice(0, DEFAULT_PINNED).map((a) => a.id)).slice(0, max),
		seen: new Set<string>(state.seenApps),
		active: apps.find((a) => a.active)?.id ?? null,
	})

	// First start: everything that exists now counts as seen, so only apps installed later get the dot
	if (state.firstRun) {
		s.seen = new Set(apps.map((a) => a.id))
		save({ seen_apps: [...s.seen] }).catch(() => undefined)
	} else if (s.active && !s.seen.has(s.active)) {
		s.seen.add(s.active)
		save({ seen_apps: [...s.seen].filter((id) => ids.has(id)) }).catch(() => undefined)
	}

	const byId = (id: string): RailApp | undefined => s.apps.find((a) => a.id === id)
	const pinnedApps = computed(() => s.pinned.map(byId).filter((a): a is RailApp => !!a))
	const otherApps = computed(() => s.apps.filter((a) => !s.pinned.includes(a.id)))
	const isFresh = (id: string) => !s.seen.has(id)
	const hasFreshUnpinned = computed(() => otherApps.value.some((a) => isFresh(a.id)))

	/**
	 *
	 */
	function persist() {
		return save({ rail_pinned: [...s.pinned], rail_customized: true })
	}

	/**
	 *
	 * @param order
	 */
	function setPinned(order: string[]) {
		s.pinned = order.filter((id, i) => ids.has(id) && order.indexOf(id) === i).slice(0, max)
		return persist()
	}

	return {
		state: s,
		max,
		pinnedApps,
		otherApps,
		hasFreshUnpinned,
		isFresh,
		byId,
		isPinned: (id: string) => s.pinned.includes(id),
		canPin: computed(() => s.pinned.length < max),
		pin(id: string, at = s.pinned.length) {
			if (s.pinned.includes(id) || s.pinned.length >= max) {
				return Promise.resolve()
			}
			const next = [...s.pinned]
			next.splice(Math.max(0, Math.min(at, next.length)), 0, id)
			return setPinned(next)
		},
		unpin(id: string) {
			return setPinned(s.pinned.filter((x) => x !== id))
		},
		toggle(id: string) {
			return s.pinned.includes(id) ? this.unpin(id) : this.pin(id)
		},
		move(id: string, to: number) {
			const next = s.pinned.filter((x) => x !== id)
			next.splice(Math.max(0, Math.min(to, next.length)), 0, id)
			return setPinned(next)
		},
	}
}
