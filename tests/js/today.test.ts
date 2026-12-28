/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { CalEvent } from '@/widgets/common/caldav'

import { expect, describe as group, it } from 'vitest'
import { agenda, minutesUntil } from '@/widgets/today/agenda'
import { BASE, baseHeight, fill, GAP, HEAD, HEAD_LANE, headFill, LANE, LOW_LANE, ROW, TALL_LANE, TITLE, TRACK } from '@/widgets/today/fill'

const NOW = new Date(2026, 11, 21, 10, 20)
const at = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m)
const ev = (id: string, start: Date, end: Date, allDay = false) => ({ id, title: id, start, end, allDay, location: '' }) as unknown as CalEvent

group('the bar in the header', () => {
	it('is as high as its events need: only the track on a free day, low boxes for many at once', () => {
		expect(headFill(1, true).ribbon).toBeLessThan(TRACK)
		expect(headFill(2, false)).toEqual({ lane: HEAD_LANE, tall: true, ribbon: TRACK + 2 * HEAD_LANE, next: 0, tomorrow: 0 })
		expect(headFill(4, false)).toMatchObject({ lane: LOW_LANE, tall: false, ribbon: TRACK + 4 * LOW_LANE })
	})
})

group('the card fills its height (way A)', () => {
	it('stays the plain bar without room to spare', () => {
		const f = fill(baseHeight(2), 2, { next: 3, tomorrow: 2 })
		expect(f).toEqual({ lane: LANE, tall: false, ribbon: baseHeight(2), next: 0, tomorrow: 0 })
		expect(baseHeight(3)).toBe(HEAD + 3 * LANE)
	})
	it('shows time and place with a single lane at no extra height', () => {
		expect(fill(BASE, 1, { next: 3, tomorrow: 2 })).toEqual({ lane: TALL_LANE, tall: true, ribbon: BASE, next: 0, tomorrow: 0 })
	})
	it('lets the bar grow first, until time and place fit', () => {
		const tall = Math.max(BASE, HEAD + 2 * TALL_LANE)
		expect(fill(tall - 1, 2, { next: 1, tomorrow: 1 }).tall).toBe(false)
		const f = fill(tall, 2, { next: 1, tomorrow: 1 })
		expect(f).toMatchObject({ tall: true, lane: TALL_LANE, ribbon: tall, next: 0, tomorrow: 0 })
	})
	it('gives what is left to "Coming next", then to "Tomorrow", in whole rows only', () => {
		const ribbon = Math.max(BASE, HEAD + TALL_LANE)
		const list = (rows: number) => GAP + TITLE + rows * ROW
		expect(fill(ribbon + list(2), 1, { next: 5, tomorrow: 2 })).toMatchObject({ next: 2, tomorrow: 0 })
		expect(fill(ribbon + list(2) + list(1), 1, { next: 2, tomorrow: 4 })).toMatchObject({ next: 2, tomorrow: 1 })
		expect(fill(ribbon + list(2) + list(1) - 1, 1, { next: 2, tomorrow: 4 })).toMatchObject({ next: 2, tomorrow: 0 })
	})
	it('shows tomorrow only once today is complete, and right away when nothing is left today', () => {
		const ribbon = Math.max(BASE, HEAD + TALL_LANE)
		expect(fill(ribbon + 1000, 1, { next: 2, tomorrow: 2 })).toMatchObject({ next: 2, tomorrow: 2 })
		expect(fill(ribbon + GAP + TITLE + ROW, 1, { next: 0, tomorrow: 3 })).toMatchObject({ next: 0, tomorrow: 1 })
	})
	it('never plans more than the space holds', () => {
		for (let space = 0; space < 900; space += 7) {
			for (const lanes of [1, 2, 3]) {
				const f = fill(space, lanes, { next: 4, tomorrow: 4 })
				const used = f.ribbon + (f.next ? GAP + TITLE + f.next * ROW : 0) + (f.tomorrow ? GAP + TITLE + f.tomorrow * ROW : 0)
				expect(f.tall ? used <= space : f.ribbon === baseHeight(lanes)).toBe(true)
			}
		}
	})
})

group('today, coming next and tomorrow', () => {
	const evs = [
		ev('standup', at(21, 9), at(21, 9, 45)),
		ev('weber', at(21, 11), at(21, 12, 30)),
		ev('holiday', at(21, 0), at(22, 0), true),
		ev('planning', at(21, 14), at(21, 15, 30)),
		ev('dentist', at(22, 8, 30), at(22, 9)),
		ev('trip', at(22, 0), at(23, 0), true),
		ev('night', at(20, 22), at(21, 1)),
	]
	const a = agenda(evs, NOW)
	it('keeps everything that touches today, also from the night before', () => {
		expect(a.today.map((e) => e.id).sort()).toEqual(['holiday', 'night', 'planning', 'standup', 'weber'])
	})
	it('lists what has not begun yet, the first one first', () => {
		expect(a.next.map((e) => e.id)).toEqual(['weber', 'planning'])
	})
	it('lists tomorrow with all-day events first', () => {
		expect(a.tomorrow.map((e) => e.id)).toEqual(['trip', 'dentist'])
	})
	it('counts down only within the hour', () => {
		expect(minutesUntil(a.next[0]!, NOW)).toBe(40)
		expect(minutesUntil(a.next[1]!, NOW)).toBeNull()
		expect(minutesUntil(evs[0]!, NOW)).toBeNull()
	})
})
