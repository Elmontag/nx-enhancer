/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest'
import { activeAnnouncements, GROUPS, tileFromHash, TILES } from '@/settings/admin/modules'
import { CHOICES, FEATURES, PRESETS } from '@/settings/catalog'

describe('tiles of the administration page', () => {
	it('every module has a tile, and every tile a module or a reason of its own', () => {
		const features = TILES.map((x) => x.feature).filter(Boolean)
		expect(features.sort()).toEqual(Object.keys(FEATURES).sort())
		expect(TILES.filter((x) => !x.feature).map((x) => x.id).sort()).toEqual(['design', 'display'])
	})

	it('every default people inherit is on exactly one tile, so none can be lost', () => {
		const shown = TILES.flatMap((x) => x.presets)
		expect([...shown].sort()).toEqual([...Object.keys(PRESETS), ...Object.keys(CHOICES)].sort())
		expect(new Set(shown).size).toBe(shown.length)
	})

	it('ids are unique and work as addresses', () => {
		expect(new Set(TILES.map((x) => x.id)).size).toBe(TILES.length)
		expect(tileFromHash('#design')?.id).toBe('design')
		expect(tileFromHash('#rail')?.id).toBe('rail')
		expect(tileFromHash('#nope')).toBeNull()
		expect(tileFromHash('#%3Cscript%3E')).toBeNull()
		expect(tileFromHash('')).toBeNull()
	})

	it('only the design tile needs the design rights', () => {
		expect(TILES.filter((x) => x.design).map((x) => x.id)).toEqual(['design'])
	})

	it('counts announcements that are shown now', () => {
		const now = 1_000_000
		const v = { announcements: [{ start: now - 10 }, { end: now - 1 }, { start: now + 10 }, {}, { start: now - 5, end: now + 5 }] }
		expect(activeAnnouncements(v, now)).toBe(3)
		expect(activeAnnouncements({}, now)).toBe(0)
	})

	it('a status line for the tiles that have one', () => {
		const rail = TILES.find((x) => x.id === 'rail')!
		expect(rail.status!({ rail_default_pinned: [] })).toBe('Order of Nextcloud')
		expect(rail.status!({ rail_default_pinned: ['files', 'calendar'] })).toBe('2 apps pinned')
		expect(TILES.find((x) => x.id === 'display')!.status!({ ui_density: 'large' })).toBe('Large')
	})

	it('sorts every tile under a topic, in the order of the topics', () => {
		const ids = GROUPS.map((g) => g.id) as string[]
		const order = TILES.map((x) => ids.indexOf(x.group))
		expect(order.every((g) => g >= 0)).toBe(true)
		expect(order).toEqual([...order].sort((a, b) => a - b))
		expect(GROUPS.every((g) => TILES.some((x) => x.group === g.id))).toBe(true)
	})
})
