/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * The tiles of the administration page: one per module, plus Display and Design, which are no
 * modules that can be switched off. Each tile owns the settings that only matter with it, so a
 * module that is off hides them. Keys come from lib/Config/Schema.php, texts from ../catalog.ts.
 */

import type { Component } from 'vue'
import type { Values } from '../useConfig'

import { AppWindow, Bell, Bookmark, Command, History, LayoutDashboard, Megaphone, Music, Palette, PanelLeft, Puzzle, Type, Zap } from 'lucide-vue-next'
import { FEATURES } from '../catalog'
import { n, t } from '@/shared/l10n'

/** Blocks a tile can show besides plain defaults; the page knows how to draw each. */
export type Editor = 'railApps' | 'providers' | 'announcements' | 'sharedShortcuts' | 'design'

/** Topics the tiles are sorted by, in this order. */
export const GROUPS = [
	{ id: 'look', label: () => t('Look') },
	{ id: 'navigation', label: () => t('Navigation and search') },
	{ id: 'start', label: () => t('Start page') },
	{ id: 'notices', label: () => t('Notices and playback') },
] as const
export type Group = typeof GROUPS[number]['id']

export interface Tile {
	id: string
	group: Group
	icon: Component
	/** feature_* key that switches the module, none for Display and Design */
	feature?: string
	label: () => string
	description: () => string
	/** defaults people inherit (switches from PRESETS, lists from CHOICES), lockable */
	presets: string[]
	editors: Editor[]
	/** one short line on the tile: the most telling current value */
	status?: (v: Values) => string
	/** false: only for those who may change the design (delegation) */
	design?: boolean
}

const list = (v: Values, k: string) => (Array.isArray(v[k]) ? (v[k] as unknown[]) : [])
const feature = (id: string) => ({ label: () => FEATURES['feature_' + id]!().label, description: () => FEATURES['feature_' + id]!().description, feature: 'feature_' + id })

/**
 * Announcements that are shown now (start and end are seconds).
 *
 * @param v values of the page
 * @param now seconds
 */
export function activeAnnouncements(v: Values, now = Date.now() / 1000): number {
	return list(v, 'announcements').filter((a) => {
		const r = a as { start?: number, end?: number }
		return !(r.start && now < r.start) && !(r.end && now >= r.end)
	}).length
}

export const TILES: Tile[] = [
	{ id: 'design', group: 'look', icon: Palette, label: () => t('Design'), description: () => t('Theme templates and own designs'), presets: [], editors: ['design'], design: true },
	{
		id: 'display',
		group: 'look',
		icon: Type,
		label: () => t('Display'),
		description: () => t('Size of the interface'),
		presets: ['ui_density'],
		editors: [],
		status: (v) => (v.ui_density === 'large' ? t('Large') : t('Standard')),
	},
	{ id: 'app_title', group: 'look', icon: AppWindow, ...feature('app_title'), presets: [], editors: [] },
	{
		id: 'rail',
		group: 'navigation',
		icon: PanelLeft,
		...feature('rail'),
		presets: ['line_icons', 'rail_names'],
		editors: ['railApps'],
		status: (v) => (list(v, 'rail_default_pinned').length ? n('%n app pinned', '%n apps pinned', list(v, 'rail_default_pinned').length) : t('Order of Nextcloud')),
	},
	{
		id: 'shortcuts',
		group: 'navigation',
		icon: Bookmark,
		...feature('shortcuts'),
		presets: ['rail_shortcuts'],
		editors: ['sharedShortcuts'],
		status: (v) => (list(v, 'shared_shortcuts').length ? n('%n shared', '%n shared', list(v, 'shared_shortcuts').length) : t('None shared')),
	},
	{
		id: 'palette',
		group: 'navigation',
		icon: Command,
		...feature('palette'),
		presets: [],
		editors: ['providers'],
		status: (v) => (list(v, 'palette_providers').length ? n('%n search provider', '%n search providers', list(v, 'palette_providers').length) : t('All providers')),
	},
	{ id: 'actions', group: 'navigation', icon: Zap, ...feature('actions'), presets: [], editors: [] },
	{ id: 'continuity', group: 'navigation', icon: History, ...feature('continuity'), presets: ['recent_sync'], editors: [] },
	{ id: 'dashboard', group: 'start', icon: LayoutDashboard, ...feature('dashboard'), presets: ['dashboard_hero', 'hero_edge', 'today_place', 'capture_place'], editors: [] },
	{ id: 'widgets', group: 'start', icon: Puzzle, ...feature('widgets'), presets: [], editors: [] },
	{
		id: 'announcements',
		group: 'notices',
		icon: Megaphone,
		...feature('announcements'),
		presets: [],
		editors: ['announcements'],
		status: (v) => (activeAnnouncements(v) ? n('%n active', '%n active', activeAnnouncements(v)) : t('None active')),
	},
	{ id: 'toasts', group: 'notices', icon: Bell, ...feature('toasts'), presets: ['toasts_bottom'], editors: [] },
	{ id: 'media', group: 'notices', icon: Music, ...feature('media'), presets: ['media_continue'], editors: [] },
]

/**
 * Tile from an address like #design; unknown ones give null.
 *
 * @param hash location.hash
 */
export function tileFromHash(hash: string): Tile | null {
	const id = decodeURIComponent(hash.replace(/^#/, ''))
	return TILES.find((x) => x.id === id) ?? null
}
