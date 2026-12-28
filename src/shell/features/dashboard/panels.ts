/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { Place, Size } from '@/shared/types'

import { loadState } from '@nextcloud/initial-state'
import { NC } from '@/shared/compat'

export interface PanelInfo { id: string, title: string, iconClass: string, iconUrl: string }

/** Admin-only widgets of this app; they go to the "Administration" tab. */
export const ADMIN_WIDGETS = ['nxenhancer-actions', 'nxenhancer-health', 'nxenhancer-security', 'nxenhancer-log', 'nxenhancer-design', 'nxenhancer-accounts', 'nxenhancer-cloudstorage', 'nxenhancer-broadcast']

/** Widgets that may be flat (½): they stack with the next small card. */
export const FLAT_WIDGETS = ['nxenhancer-capture', 'nxenhancer-storage']

/** Widgets that can stand in the header of the start page, with the setting that says so. */
export const HEAD_WIDGETS: Record<string, 'today_place' | 'capture_place'> = {
	'nxenhancer-today': 'today_place',
	'nxenhancer-capture': 'capture_place',
}
/** Where they stand; empty without our header (it can be switched off): then all are cards. */
let places: Record<string, Place> = {}
let fixed: string[] = []
/**
 * Says where those widgets stand.
 *
 * @param next place by widget id
 * @param locked settings the administration has locked
 */
export function setPlaces(next: Record<string, Place>, locked = fixed): void {
	places = { ...next }
	fixed = locked
}
/** Where they stand now. */
export function allPlaces(): Record<string, Place> {
	return { ...places }
}

/**
 * Sizes a widget offers, the header among them; a place the administration locked is the only one.
 *
 * @param id widget id
 */
export function sizesFor(id: string): Size[] {
	const locked = fixed.includes(HEAD_WIDGETS[id]!)
	if (places[id] === 'header' && locked) {
		return ['t']
	}
	return [
		...(places[id] && !locked ? ['t' as Size] : []),
		...(FLAT_WIDGETS.includes(id) ? ['h' as Size] : []),
		's',
		'm',
		'l',
	]
}

let known: Record<string, PanelInfo> | null = null

/**
 *
 */
export function panelInfos(): Record<string, PanelInfo> {
	if (!known) {
		// @nc-compat 34+: the dashboard app publishes its widgets as initial state "panels"
		const raw = loadState<Record<string, Partial<PanelInfo>>>('dashboard', 'panels', {})
		known = {}
		for (const [id, p] of Object.entries(raw ?? {})) {
			known[id] = { id, title: String(p?.title ?? ''), iconClass: String(p?.iconClass ?? ''), iconUrl: String(p?.iconUrl ?? '') }
		}
	}
	return known
}

/**
 * Finds the widget id of a dashboard panel element, for any widget:
 * own widgets mark themselves; Nextcloud 35 marks the content with data-id;
 * otherwise title (and icon) are matched against the dashboard's own data.
 *
 * @param panel
 */
export function panelId(panel: HTMLElement): string | null {
	const own = panel.querySelector<HTMLElement>('[data-nxe-widget]')?.dataset.nxeWidget
	if (own) {
		return own
	}
	// @nc-compat 35+: panel content carries data-id with the widget id
	const dataId = panel.querySelector<HTMLElement>(':scope > .panel--content > [data-id]')?.dataset.id
	if (dataId) {
		return dataId
	}
	// @nc-compat 34: no id in the markup, match by title and icon
	const h2 = panel.querySelector('.panel--header h2')
	const title = h2?.textContent?.trim() ?? ''
	const iconClass = h2?.querySelector('span[class^="icon-"], span[class*=" icon-"]')?.className ?? ''
	const iconSrc = h2?.querySelector('img')?.getAttribute('src') ?? ''
	const candidates = Object.values(panelInfos()).filter((p) => p.title.trim() === title)
	if (candidates.length === 1) {
		return candidates[0]!.id
	}
	const byIcon = candidates.find((p) => (p.iconClass && iconClass.includes(p.iconClass)) || (p.iconUrl && iconSrc && p.iconUrl.endsWith(iconSrc)))
	return byIcon?.id ?? null
}

/**
 *
 */
export function panels(): HTMLElement[] {
	return [...document.querySelectorAll<HTMLElement>(NC.dashboardPanel)]
}

/** Defaults of the cards, chosen so that rows are filled. */
export const DEFAULT_SIZES: Record<string, Size> = {
	'nxenhancer-today': 'm',
	'nxenhancer-continue': 'm',
	'nxenhancer-storage': 'h',
	'nxenhancer-actions': 'l',
	'nxenhancer-security': 'm',
	'nxenhancer-log': 'm',
	'nxenhancer-accounts': 'l',
	'nxenhancer-cloudstorage': 'm',
}

/**
 * The size a widget shows with: chosen, else in the header, else its default, else small.
 *
 * @param id widget id
 * @param sizes chosen sizes
 * @param at places of the widgets that can stand in the header
 */
export function sizeOf(id: string, sizes: Record<string, Size>, at = places): Size {
	if (at[id] === 'header') {
		return 't'
	}
	const s = sizes[id]
	return s && sizesFor(id).includes(s) ? s : DEFAULT_SIZES[id] ?? 's'
}

/**
 * Marks panels with their id, size and admin flag; only data attributes, no DOM inserted.
 *
 * @param sizes
 */
export function markPanels(sizes: Record<string, Size>): void {
	for (const p of panels()) {
		const id = p.dataset.nxeId || panelId(p)
		if (!id) {
			continue
		}
		if (p.dataset.nxeId !== id) {
			p.dataset.nxeId = id
		}
		const size = sizeOf(id, sizes)
		if (p.dataset.nxeSize !== size) {
			p.dataset.nxeSize = size
		}
		const admin = ADMIN_WIDGETS.includes(id) ? '1' : '0'
		if (p.dataset.nxeAdmin !== admin) {
			p.dataset.nxeAdmin = admin
		}
	}
}
