/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { NavApp, ShellState } from '@/shared/types'

import { loadState } from '@nextcloud/initial-state'
import { cssUrl, safeUrl } from '@/shared/url'

export interface RailApp extends NavApp {
	/** CSS url() for the app's own icon, used as a mask; null if not same-origin */
	iconCss: string | null
}

/**
 * Reads the server-provided state and drops anything that does not look right,
 * so a malformed or hostile entry can never reach the DOM as a link or style.
 */
export function readShellState(): ShellState | null {
	const s = loadState<ShellState | null>('nxenhancer', 'shell', null)
	if (!s || typeof s !== 'object' || !Array.isArray(s.apps) || !s.features) {
		return null
	}
	return s
}

/**
 *
 * @param list
 */
export function cleanApps(list: NavApp[]): RailApp[] {
	const out: RailApp[] = []
	for (const a of list) {
		if (!a || typeof a.id !== 'string' || !/^[a-z0-9_.-]{1,64}$/.test(a.id) || typeof a.name !== 'string') {
			continue
		}
		const href = safeUrl(a.href, true)
		if (!href) {
			continue
		}
		out.push({ ...a, href, unread: Math.max(0, Number(a.unread) || 0), iconCss: cssUrl(a.icon) })
	}
	return out
}
