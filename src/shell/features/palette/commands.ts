/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { loadState } from '@nextcloud/initial-state'
import { cssUrl, safeUrl } from '@/shared/url'

export interface Command {
	id: string
	name: string
	href: string
	iconCss: string | null
}

/**
 * Entries of the account menu (settings, administration, help, …) as palette commands.
 * Generic: whatever Nextcloud and its apps put into that menu for this user.
 */
export function settingsCommands(): Command[] {
	// @nc-compat 34+: core provides the account menu entries as initial state "settingsNavEntries"
	const raw = loadState<Record<string, { id?: unknown, name?: unknown, href?: unknown, icon?: unknown }> | unknown[]>('core', 'settingsNavEntries', {})
	const list = Array.isArray(raw) ? raw : Object.values(raw ?? {})
	const out: Command[] = []
	for (const e of list as Array<Record<string, unknown>>) {
		const href = safeUrl(e?.href, true)
		if (!href || typeof e.id !== 'string' || typeof e.name !== 'string') {
			continue
		}
		out.push({ id: e.id, name: e.name, href, iconCss: cssUrl(e.icon) })
	}
	return out
}
