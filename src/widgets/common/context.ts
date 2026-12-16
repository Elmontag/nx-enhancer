/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { getCurrentUser } from '@nextcloud/auth'
import { loadState } from '@nextcloud/initial-state'

export interface WidgetState {
	isAdmin: boolean
	hiddenCalendars: string[]
	apps: Record<string, boolean>
}

let cached: WidgetState | null = null

/**
 *
 */
export function widgetState(): WidgetState {
	if (!cached) {
		const s = loadState<Partial<WidgetState>>('nxenhancer', 'widgets', {})
		cached = { isAdmin: !!s.isAdmin, hiddenCalendars: Array.isArray(s.hiddenCalendars) ? s.hiddenCalendars : [], apps: s.apps ?? {} }
	}
	return cached
}

export const hasApp = (id: string): boolean => widgetState().apps[id] === true
export const uid = (): string => getCurrentUser()?.uid ?? ''

/**
 * Tells the start page how many notes an admin widget has (badge on the Administration tab).
 *
 * @param id widget id
 * @param count open notes
 */
export function reportHints(id: string, count: number): void {
	window.dispatchEvent(new CustomEvent('nxe:hints', { detail: { id, count } }))
}
