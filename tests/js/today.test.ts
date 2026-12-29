/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { CalEvent } from '@/widgets/common/caldav'

import { expect, describe as group, it } from 'vitest'
import { spanText } from '@/widgets/common/days'
import { agenda, minutesUntil, takesDay } from '@/widgets/today/agenda'
import { BASE, baseHeight, fill, GAP, HEAD, HEAD_LANE, headFill, LANE, LOW_LANE, ROW, TALL_LANE, TITLE, TRACK } from '@/widgets/today/fill'
import { ribbon } from '@/widgets/today/ribbon'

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

group('hours the bar covers', () => {
	const bar = (...e: CalEvent[]) => ribbon(e, NOW, 18)
	const hoursOf = (...e: CalEvent[]) => { const { ticks } = bar(...e); return [ticks[0]!.h, ticks.at(-1)!.h] }
	it('is the working day as long as everything fits', () => {
		expect(hoursOf()).toEqual([8, 18])
		expect(hoursOf(ev('a', at(21, 8), at(21, 18)))).toEqual([8, 18])
	})
	it('grows for what is earlier or later today', () => {
		expect(hoursOf(ev('early', at(21, 6, 30), at(21, 7)))).toEqual([6, 18])
		expect(hoursOf(ev('late', at(21, 19), at(21, 20, 30)))).toEqual([8, 22])
		expect(hoursOf(ev('midnight', at(21, 22), at(22, 0)))).toEqual([8, 24])
	})
	it('across midnight only the end that is today counts, the box runs to the edge', () => {
		expect(hoursOf(ev('shift', at(21, 21), at(22, 6)))).toEqual([8, 24])
		expect(hoursOf(ev('party', at(21, 23, 30), at(22, 3)))).toEqual([8, 24])
		expect(hoursOf(ev('shift', at(20, 22), at(21, 6)))).toEqual([4, 18])
		expect(hoursOf(ev('party', at(20, 22), at(21, 1)))).toEqual([0, 18])
		const [b] = bar(ev('trip', at(20, 9), at(21, 13))).boxes
		expect(b).toMatchObject({ left: 0, width: 50, before: true, after: false })
	})
	it('leaves short events readable on a longer bar, never at the cost of the next one', () => {
		const long = [ev('run', at(21, 6), at(21, 6, 30)), ev('late', at(21, 23), at(22, 0))]
		expect(bar(...long).boxes[0]!.width).toBeCloseTo(7.5)
		const [run, next] = bar(...long, ev('next', at(21, 6, 45), at(21, 8))).boxes
		expect(run!.left + run!.width).toBeLessThanOrEqual(next!.left + 1e-9)
	})
	it('days of a trip do not stretch it', () => {
		const v = bar(ev('trip', at(21, 13), at(24, 16)))
		expect([v.ticks[0]!.h, v.ticks.at(-1)!.h]).toEqual([8, 18])
		expect(v.boxes[0]).toMatchObject({ left: 50, width: 50, before: false, after: true })
	})
	it('never draws a box outside of the bar', () => {
		for (let a = -30; a < 24; a += 1.5) {
			for (let d = 0; d < 60; d += 2.5) {
				const e = ev('x', at(21, 0, a * 60), at(21, 0, (a + d) * 60))
				if (e.end <= at(21, 0) || takesDay(e, NOW)) {
					continue
				}
				const [b] = bar(e).boxes
				expect(b!.left).toBeGreaterThanOrEqual(0)
				expect(b!.width).toBeGreaterThan(0)
				expect(b!.left + b!.width).toBeLessThanOrEqual(100.001)
			}
		}
	})
	it('an event over all of today belongs to the all-day line, with or without times', () => {
		expect(takesDay(ev('trip', at(20, 9), at(23, 16)), NOW)).toBe(true)
		expect(takesDay(ev('holiday', at(21, 0), at(22, 0), true), NOW)).toBe(true)
		expect(takesDay(ev('trip', at(21, 9), at(23, 16)), NOW)).toBe(false)
		expect(takesDay(ev('trip', at(19, 9), at(21, 16)), NOW)).toBe(false)
	})
	it('names the day of the end that is not today', () => {
		const day = (d: number) => at(d, 12).toLocaleDateString('en', { weekday: 'short' })
		expect(spanText(ev('a', at(21, 9), at(22, 0)), NOW)).not.toContain(day(22))
		expect(spanText(ev('a', at(21, 22), at(22, 6)), NOW)).toContain(`– ${day(22)} `)
		expect(spanText(ev('a', at(20, 22), at(21, 6)), NOW)).toMatch(new RegExp(`^${day(20)} `))
	})
})

group('what is over, running and to come', () => {
	const boxes = (...e: CalEvent[]) => Object.fromEntries(ribbon(e, NOW).boxes.map((b) => [b.e.id, b]))
	it('marks an event as running from its first minute to its last', () => {
		const b = boxes(ev('over', at(21, 9), at(21, 10, 20)), ev('starts', at(21, 10, 20), at(21, 11)), ev('half', at(21, 9, 20), at(21, 11, 20)), ev('later', at(21, 14), at(21, 15)))
		expect([b.over!.past, b.over!.running]).toEqual([true, false])
		expect([b.starts!.running, b.starts!.done]).toEqual([true, 0])
		expect(b.half!.running).toBe(true)
		expect(b.half!.done).toBeCloseTo(50)
		expect([b.later!.past, b.later!.running, b.later!.done]).toEqual([false, false, 0])
	})
	it('knows how much is over of what began yesterday or ends tomorrow', () => {
		const b = boxes(ev('since', at(20, 20), at(21, 12)), ev('trip', at(21, 9), at(22, 9)))
		const now = ribbon([], NOW).now!
		for (const x of [b.since!, b.trip!]) {
			expect(x.running).toBe(true)
			expect(x.left + x.width * x.done / 100).toBeCloseTo(now)
		}
	})
})
