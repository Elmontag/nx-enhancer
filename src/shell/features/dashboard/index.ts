/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { ShellState, Size } from '@/shared/types'

import { createApp, h, reactive } from 'vue'
import Hero from './Hero.vue'
import LayoutDialog from './LayoutDialog.vue'
import { mountCut } from './cut'
import { columnsFor, packRows, place } from './grid'
import { fillHead } from './head'
import { guess, headKey, recallRow, rememberRows, reserve, rowKey, whenLoaded } from './heights'
import { ADMIN_WIDGETS, markPanels, panels, setPlaces, sizeOf } from './panels'
import { autoRefresh, markRefresh, rememberItems } from './refresh'
import { NC } from '@/shared/compat'
import { onDomChange } from '@/shared/dom'

/** Widest content of the start page; the header runs edge to edge. */
const CAP = 1800

/**
 * Dashboard around Nextcloud's own dashboard: a header with greeting, quick capture, the day,
 * search and focus; one row grid with the same card look for all widgets, including those of other
 * apps; an "Administration" tab for admin widgets. Which widgets are shown and their order
 * stay with Nextcloud (its dialog, dragging the card heads).
 *
 * @param state shell state from the server
 * @param openPalette opens the command palette, null when it is off
 */
export function mountDashboard(state: ShellState, openPalette: (() => void) | null): void {
	const dash = document.querySelector<HTMLElement>(NC.dashboard)
	if (!dash || dash.querySelector('.nxe-hero-root')) {
		return
	}
	document.documentElement.classList.add('nxe-dash')
	setPlaces(state.features.hero ? state.dashboardPlaces ?? {} : {}, state.dashboardFixed ?? [])
	const sizes = reactive<Record<string, Size>>({ ...(state.dashboardSizes ?? {}) })
	const ui = reactive({ adminCount: 0, hints: {} as Record<string, number> })
	let frame = 0
	const checkCut = mountCut(dash)
	/** Rows keep their place free until all cards are loaded (heights.ts). */
	let loaded = false
	/** The rows as they stand: name and number of tracks. */
	let rows: Array<[key: string, tracks: number]> = []

	/** Places the visible cards in the row grid. */
	const layout = () => {
		frame = 0
		const box = document.querySelector<HTMLElement>(NC.dashboardPanels)
		if (!box) {
			return
		}
		const width = box.clientWidth
		const cols = columnsFor(width)
		const tab = dash.dataset.nxeTab === 'admin' ? '1' : '0'
		const visible = panels().filter((p) => p.dataset.nxeSize !== 't').filter((p) => (p.dataset.nxeAdmin ?? '0') === tab || !(state.user.isAdmin && ui.adminCount > 0))
		box.dataset.nxeCols = String(cols)
		const packed = packRows(visible.map((p) => ({ item: p, size: sizeOf(p.dataset.nxeId ?? '', sizes) })), cols)
		const { at, tracks } = place(packed)
		rows = packed.map((row) => [rowKey(row, (p) => p.dataset.nxeId ?? ''), row.some((c) => c.items.length > 1) ? 2 : 1])
		for (const p of panels()) {
			const pos = at.get(p)
			const column = pos?.column ?? ''
			const row = pos?.row ?? ''
			if (p.style.gridColumn !== column || p.style.gridRow !== row) {
				p.style.gridColumn = column
				p.style.gridRow = row
			}
		}
		const least = loaded ? [] : packed.flatMap((row, i) => recallRow(...rows[i]!) ?? guess(row))
		const tpl = reserve(tracks, least).join(' ')
		if (box.style.gridTemplateRows !== tpl) {
			box.style.gridTemplateRows = tpl
		}
		checkCut()
	}
	/** Remembers the rows as high as they are now; only when nothing is reserved any more. */
	const keepHeights = () => {
		const box = document.querySelector<HTMLElement>(NC.dashboardPanels)
		if (!box || !loaded || frame) {
			return
		}
		const px = getComputedStyle(box).gridTemplateRows.split(' ').map((x) => Math.round(parseFloat(x)))
		if (px.length === rows.reduce((n, [, count]) => n + count, 0) && px.every(Number.isFinite)) {
			let i = 0
			rememberRows(Object.fromEntries(rows.map(([key, count]) => [key, px.slice(i, i += count)])))
		}
	}
	const schedule = () => { frame ||= requestAnimationFrame(layout) }

	const apply = () => {
		markPanels(sizes)
		fillHead(dash)
		markRefresh()
		ui.adminCount = panels().filter((p) => ADMIN_WIDGETS.includes(p.dataset.nxeId ?? '')).length
		schedule()
	}

	const dialogHost = document.createElement('div')
	document.body.appendChild(dialogHost)
	const dialog = createApp({
		render: () => h(LayoutDialog, {
			ref: 'd',
			sizes,
			apps: state.apps,
			isAdmin: state.user.isAdmin,
			onSizes: (next: Record<string, Size>) => {
				Object.keys(sizes).forEach((k) => delete sizes[k])
				Object.assign(sizes, next)
				apply()
			},
		}),
	}).mount(dialogHost) as unknown as { $refs: { d: { open: () => void } } }

	// "Customize" of the dashboard opens our dialog, too. A click by script is our own way to
	// Nextcloud's dialog (LayoutDialog.vue)
	document.addEventListener('click', (e) => {
		if (e.isTrusted && (e.target as Element | null)?.closest?.(NC.dashboardEditButton)) {
			e.preventDefault()
			e.stopPropagation()
			dialog.$refs.d.open()
		}
	}, true)

	// Admin widgets report open notes (updates, setup warnings, errors) for the tab badge
	window.addEventListener('nxe:hints', (e) => {
		const d = (e as CustomEvent<{ id?: unknown, count?: unknown }>).detail
		if (typeof d?.id === 'string' && Number.isInteger(d.count)) {
			ui.hints[d.id] = d.count as number
		}
	})

	let releaseHead = () => {}
	let keepHead = () => {}
	if (state.features.hero) {
		const host = document.createElement('div')
		host.className = 'nxe-hero-root'
		dash.prepend(host)
		const first = (state.user.displayName || state.user.uid).trim().split(/\s+/)[0] ?? ''
		createApp({
			render: () => h(Hero, {
				firstName: first,
				isAdmin: state.user.isAdmin,
				adminCount: ui.adminCount,
				adminHints: Object.values(ui.hints).reduce((a, b) => a + b, 0),
				palette: !!openPalette,
				apps: state.enabledApps ?? {},
				canBackground: state.canBackground === true,
				onPalette: () => openPalette?.(),
				onLayout: () => dialog.$refs.d.open(),
				onTab: (tab: 'start' | 'admin') => {
					dash.dataset.nxeTab = tab
					schedule()
				},
			}),
		}).mount(host)
		// the header keeps its height from last time until everything is there, like the rows below
		const head = () => headKey(dash.dataset.nxeTab ?? '')
		const least = recallRow(head(), 1)?.[0] ?? 0
		host.style.minHeight = least ? least + 'px' : ''
		releaseHead = () => { host.style.minHeight = '' }
		keepHead = () => {
			const px = host.querySelector<HTMLElement>('.nxe-hero')?.offsetHeight
			if (px) {
				rememberRows({ [head()]: [px] })
			}
		}
		// The scene behind the page ends below the header, however high that is. One custom
		// property on <html> is all the theme and the styles need (--theme-head-h).
		const measure = () => {
			const hero = host.querySelector<HTMLElement>('.nxe-hero')
			if (hero) {
				document.documentElement.style.setProperty('--nxe-head-h', Math.round(Math.max(hero.offsetHeight, parseFloat(host.style.minHeight) || 0)) + 'px')
			}
		}
		new ResizeObserver(measure).observe(host)
		measure()
	}
	rememberItems()
	apply()
	autoRefresh()
	// container width changes: rail, sidebar, window
	const box = document.querySelector<HTMLElement>(NC.dashboardPanels)
	if (box) {
		new ResizeObserver(schedule).observe(box)
		whenLoaded(box, () => panels().filter((p) => p.offsetParent !== null), () => {
			loaded = true
			releaseHead()
			layout()
			keepHeights()
			keepHead()
		})
		window.addEventListener('pagehide', () => {
			keepHeights()
			if (loaded) {
				keepHead()
			}
		})
	}
	dash.style.setProperty('--nxe-cap', CAP + 'px')
	onDomChange(() => {
		if (document.querySelector(NC.dashboard)) {
			apply()
		}
	})
}
