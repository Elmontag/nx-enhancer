/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { InjectionKey, Ref } from 'vue'

import { onBeforeUnmount, onMounted, provide, ref, shallowRef } from 'vue'
import { forgetAll } from './sources'
import { freeze, recall, remember } from '@/shared/remember'

/** What the card head needs for its refresh button (WidgetHead.vue). */
export interface Refresh { busy: Ref<boolean>, run: () => Promise<void> }
export const REFRESH: InjectionKey<Refresh> = Symbol('nxe-refresh')

/** Coming back to the tab reloads only what is older than this. */
const FRESH_MS = 15_000

/**
 * Loads data for a widget, refreshes it periodically while the page is visible
 * and when the tab becomes visible again. Only the latest request wins. Widgets with
 * a refresh interval also get a refresh button in their head.
 *
 * @param fn loads the data; `fresh` when the person asked for it, `show` displays a first part early
 * @param refreshMs 0 = load once
 * @param keep name under which the answer is remembered: the next visit shows it at once and
 * loads the current state unseen behind it; plain data only
 */
export function useLoader<T>(fn: (fresh: boolean, show: (part: T) => void) => Promise<T>, refreshMs = 0, keep = ''): { data: Ref<T | null>, loading: Ref<boolean>, error: Ref<boolean>, reload: () => Promise<void> } {
	const known = keep ? recall<T>(keep) : null
	let shown = known === null ? '' : freeze(known)
	const data = shallowRef<T | null>(known)
	const loading = ref(known === null)
	const error = ref(false)
	const busy = ref(false)
	let seq = 0
	let at = 0
	let timer: ReturnType<typeof setInterval> | undefined

	/**
	 *
	 * @param fresh
	 */
	async function load(fresh = false) {
		const my = ++seq
		const show = (part: T) => {
			if (my === seq) {
				data.value = part
				loading.value = false
			}
		}
		try {
			const d = await fn(fresh, show)
			if (my === seq) {
				const now = keep ? freeze(d) : ''
				// the same answer again changes nothing on the page
				if (!keep || now !== shown) {
					data.value = d
					shown = now
				}
				if (keep) {
					remember(keep, d)
				}
				error.value = false
				at = Date.now()
			}
		} catch (e) {
			if (my === seq) {
				error.value = true
				// eslint-disable-next-line no-console -- diagnostics for administrators
				console.warn('[NX Enhancer]', e)
			}
		} finally {
			if (my === seq) {
				loading.value = false
			}
		}
	}
	const reload = () => load()
	/** Asked for by the person: skips everything remembered on this page. */
	async function run() {
		if (busy.value) {
			return
		}
		busy.value = true
		forgetAll()
		try {
			await load(true)
		} finally {
			busy.value = false
		}
	}
	if (refreshMs) {
		provide(REFRESH, { busy, run })
	}
	const onVisible = () => { if (!document.hidden && Date.now() - at > FRESH_MS) { reload() } }
	onMounted(() => {
		reload()
		if (refreshMs) {
			timer = setInterval(() => { if (!document.hidden) { reload() } }, refreshMs)
			document.addEventListener('visibilitychange', onVisible)
		}
	})
	onBeforeUnmount(() => {
		clearInterval(timer)
		document.removeEventListener('visibilitychange', onVisible)
	})
	return { data: data as Ref<T | null>, loading, error, reload }
}
