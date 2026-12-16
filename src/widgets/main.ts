/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { Component } from 'vue'

import { loadState } from '@nextcloud/initial-state'
import { createApp } from 'vue'

import './widgets.scss'

type Loader = () => Promise<{ default: Component }>

/** Widget id → component, loaded only when the widget is actually on the dashboard. */
const WIDGETS: Record<string, Loader> = {
	'nxenhancer-today': () => import('./today/TodayWidget.vue'),
	'nxenhancer-upcoming': () => import('./upcoming/UpcomingWidget.vue'),
	'nxenhancer-tasks': () => import('./tasks/TasksWidget.vue'),
	'nxenhancer-inbox': () => import('./inbox/InboxWidget.vue'),
	'nxenhancer-continue': () => import('./continue/ContinueWidget.vue'),
	'nxenhancer-capture': () => import('./capture/CaptureWidget.vue'),
	'nxenhancer-favorites': () => import('./favorites/FavoritesWidget.vue'),
	'nxenhancer-notes': () => import('./notes/NotesWidget.vue'),
	'nxenhancer-storage': () => import('./storage/StorageWidget.vue'),
	'nxenhancer-actions': () => import('./admin/ActionsWidget.vue'),
	'nxenhancer-health': () => import('./admin/HealthWidget.vue'),
	'nxenhancer-security': () => import('./admin/SecurityWidget.vue'),
	'nxenhancer-log': () => import('./admin/LogWidget.vue'),
	'nxenhancer-design': () => import('./admin/DesignWidget.vue'),
	'nxenhancer-accounts': () => import('./admin/AccountsWidget.vue'),
	'nxenhancer-cloudstorage': () => import('./admin/CloudStorageWidget.vue'),
	'nxenhancer-broadcast': () => import('./admin/BroadcastWidget.vue'),
}

export interface DashboardApi { register: (id: string, cb: (el: HTMLElement) => void) => void }

/** The dashboard's registration API, once it is there. */
function dashboard(): DashboardApi | null {
	// @nc-compat 34+: widgets render through window.OCA.Dashboard.register(id, (el, { widget }) => …)
	return (window as unknown as { OCA?: { Dashboard?: DashboardApi } }).OCA?.Dashboard ?? null
}

/**
 * The widgets the server offers this person (admin widgets only for administrators).
 * Registering others makes the dashboard fail on ids it does not know.
 */
export function offered(): Set<string> | null {
	try {
		// @nc-compat 34-35: the dashboard provides its panels as initial state, keyed by id
		const panels = loadState<Record<string, unknown> | Array<{ id?: string }>>('dashboard', 'panels')
		return new Set(Array.isArray(panels) ? panels.map((p) => String(p?.id ?? '')) : Object.keys(panels ?? {}))
	} catch {
		return null
	}
}

/**
 * Registers the render callbacks of our widgets with the dashboard.
 *
 * @param api the dashboard's registration API
 * @param ids widgets to register; null registers all (state not available)
 */
export function register(api: DashboardApi, ids: Set<string> | null = offered()) {
	for (const [id, load] of Object.entries(WIDGETS)) {
		if (ids && !ids.has(id)) {
			continue
		}
		api.register(id, (el) => {
			el.dataset.nxeWidget = id
			el.classList.add('nxe-widget')
			load().then((m) => createApp(m.default).provide('nxeEl', el).mount(el)).catch((e) => {
				el.textContent = ''
				// eslint-disable-next-line no-console -- diagnostics for administrators
				console.error('[NX Enhancer] widget ' + id, e)
			})
		})
	}
}

// The dashboard script may run after ours: wait for its API (at most ~15 s)
let tries = 0
;(function wait() {
	const api = dashboard()
	if (api) {
		register(api)
	} else if (++tries < 300) {
		setTimeout(wait, 50)
	}
})()
