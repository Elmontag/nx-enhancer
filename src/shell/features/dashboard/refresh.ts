/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { panels } from './panels'
import { t } from '@/shared/l10n'
import { recall, remember } from '@/shared/remember'

/**
 * Keeps the widgets of other apps (Mail, Calendar, Talk, …) up to date. Nextcloud loads
 * them once per page and again only when the app asks for it – Mail never does. Works
 * for every widget Nextcloud renders from its item API, known or not; our own widgets
 * refresh themselves (widgets/common/useLoader.ts).
 */
interface ApiWidget { id: string, item_api_versions?: number[], reload_interval?: number }
interface DashboardApp {
	apiWidgets?: Record<string, ApiWidget>
	apiWidgetItems?: Record<string, unknown>
	loadingItems?: boolean
	fetchApiWidgetItems: (ids: string[], merge: boolean) => Promise<void>
}

const EVERY_MS = 5 * 60 * 1000
/** Coming back to the tab reloads only what is older than this. */
const FRESH_MS = 60 * 1000
/** Lucide "refresh-cw", the same icon our own widgets use. */
const ICON = ['M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8', 'M21 3v5h-5', 'M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16', 'M8 16H3v5']

const loadedAt = new Map<string, number>()
const started = Date.now()

/** Nextcloud's dashboard component; null if a future version hides it (then there is no button). */
function dashboardApp(): DashboardApp | null {
	let el = document.querySelector<HTMLElement>('#app-dashboard') as (HTMLElement & { __vue__?: unknown, _vnode?: { component?: { proxy?: unknown } } }) | null
	// @nc-compat 34: Vue 2 keeps the component at its element
	let vm = el?.__vue__
	// @nc-compat 35+: Vue 3 keeps it at the element the app is mounted to
	for (; el && !vm; el = el.parentElement) {
		vm = el._vnode?.component?.proxy
	}
	const app = vm as DashboardApp | undefined
	return typeof app?.fetchApiWidgetItems === 'function' ? app : null
}

/**
 * Widgets Nextcloud renders from its item API (version 2), not the ones that render themselves.
 *
 * @param widgets the widgets as the dashboard API lists them
 */
export function refreshable(widgets: Record<string, ApiWidget> | undefined): string[] {
	return Object.values(widgets ?? {}).filter((w) => w && typeof w.id === 'string' && !!w.item_api_versions?.includes(2)).map((w) => w.id)
}

/**
 * Loads the items of these widgets again.
 *
 * @param app Nextcloud's dashboard component
 * @param ids widget ids
 */
async function load(app: DashboardApp, ids: string[]): Promise<void> {
	await app.fetchApiWidgetItems(ids, true)
	ids.forEach((id) => loadedAt.set(id, Date.now()))
}

/**
 * The button in the head of one card.
 *
 * @param id widget id
 */
function button(id: string): HTMLButtonElement {
	const b = document.createElement('button')
	b.type = 'button'
	b.className = 'nxe-refresh'
	b.title = t('Refresh')
	b.setAttribute('aria-label', t('Refresh'))
	const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
	for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: '16', height: '16', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) {
		svg.setAttribute(k, v)
	}
	for (const d of ICON) {
		const p = document.createElementNS('http://www.w3.org/2000/svg', 'path')
		p.setAttribute('d', d)
		svg.appendChild(p)
	}
	b.appendChild(svg)
	b.addEventListener('click', async () => {
		const app = dashboardApp()
		if (!app || b.classList.contains('is-busy')) {
			return
		}
		b.classList.add('is-busy')
		b.setAttribute('aria-busy', 'true')
		// Nextcloud keeps the old items when a request fails
		await load(app, [id]).catch(() => undefined)
		b.classList.remove('is-busy')
		b.removeAttribute('aria-busy')
	})
	return b
}

/** Adds the button to every card that can be refreshed; called whenever the dashboard changed. */
export function markRefresh(): void {
	const ids = new Set(refreshable(dashboardApp()?.apiWidgets))
	for (const p of panels()) {
		const head = p.querySelector<HTMLElement>(':scope > .panel--header')
		const id = p.dataset.nxeId ?? ''
		if (head && ids.has(id) && !head.querySelector(':scope > .nxe-refresh')) {
			head.appendChild(button(id))
		}
	}
}

/**
 * Shows the last known items of those cards until Nextcloud has the current ones; it loads them
 * on every visit anyway and simply replaces ours. If a future version calls its data differently,
 * nothing happens here.
 */
export function rememberItems(): void {
	const app = dashboardApp()
	if (!app || typeof app.loadingItems !== 'boolean') {
		return
	}
	const known = recall<{ widgets: Record<string, ApiWidget>, items: Record<string, unknown> }>('others')
	if (app.loadingItems && known?.widgets && known.items) {
		if (!Object.keys(app.apiWidgets ?? {}).length) {
			app.apiWidgets = known.widgets
		}
		app.apiWidgetItems = known.items
		app.loadingItems = false
	}
	window.addEventListener('pagehide', () => {
		const items = app.apiWidgetItems ?? {}
		if (Object.keys(items).length) {
			remember('others', { widgets: app.apiWidgets, items })
		}
	})
}

/** Refreshes shown cards regularly while the page is visible, and when the person comes back to it. */
export function autoRefresh(): void {
	const run = (maxAge: number) => {
		const app = dashboardApp()
		if (!app || document.hidden) {
			return
		}
		const shown = new Set(panels().map((p) => p.dataset.nxeId ?? ''))
		for (const id of refreshable(app.apiWidgets)) {
			// widgets that ask for short intervals are already kept up to date by Nextcloud
			const own = (app.apiWidgets?.[id]?.reload_interval ?? 0) * 1000
			if (shown.has(id) && !(own > 0 && own <= maxAge) && Date.now() - (loadedAt.get(id) ?? started) >= maxAge) {
				load(app, [id]).catch(() => undefined)
			}
		}
	}
	setInterval(() => run(EVERY_MS), 60 * 1000)
	document.addEventListener('visibilitychange', () => run(FRESH_MS))
}
