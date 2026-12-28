/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { CalEvent } from '../common/caldav'

import { sameDay } from '../common/days'

const FIRST = 8
const LAST = 22
/** Shorter events are drawn this long (hours), so there is something to read and to hit. */
const SHORTEST = 0.75

export interface RibbonView {
	ticks: Array<{ h: number, at: number }>
	boxes: Array<{ e: CalEvent, left: number, width: number, lane: number, past: boolean }>
	lanes: number
	now: number | null
}

const hours = (d: Date) => d.getHours() + d.getMinutes() / 60

/**
 * Positions (in percent) for the timeline of a day: a label every two hours, events side by
 * side in as many lanes as overlap, the current time.
 *
 * @param events events with a time that touch the day
 * @param now the current time
 * @param until the bar reaches at least to this hour
 */
export function ribbon(events: CalEvent[], now: Date, until = LAST): RibbonView {
	const spans = events.map((e) => ({ e, a: sameDay(e.start, now) ? hours(e.start) : 0, b: sameDay(e.end, now) ? hours(e.end) : 24 }))
	let first = Math.min(FIRST, ...spans.map((s) => Math.floor(s.a)))
	let last = Math.max(until, ...spans.map((s) => Math.ceil(s.b)))
	first -= first % 2
	last = Math.min(24, last + last % 2)
	const pos = (h: number) => ((h - first) / (last - first)) * 100
	const ticks: RibbonView['ticks'] = []
	for (let h = first; h <= last; h += 2) {
		ticks.push({ h, at: pos(h) })
	}
	// lanes follow the real times: an event that starts when another ends shares its lane
	const free: number[] = []
	const placed = spans.sort((x, y) => x.a - y.a || y.b - x.b).map(({ e, a, b }) => {
		let lane = free.findIndex((until) => until <= a)
		if (lane < 0) {
			lane = free.length
		}
		// an event without a duration still takes its minute, so nothing is drawn onto it
		const until = Math.max(b, a + 1 / 60)
		free[lane] = until
		return { e, a, b: until, lane }
	})
	// a short event is drawn longer so it can be read and hit, but never into the next one of its lane
	const boxes = placed.map(({ e, a, b, lane }, i) => {
		const next = Math.min(last, ...placed.filter((o, j) => j !== i && o.lane === lane && o.a >= b).map((o) => o.a))
		const from = Math.min(a, last - SHORTEST)
		const end = Math.max(Math.min(b, last), Math.min(next, from + SHORTEST))
		return { e, left: pos(from), width: pos(end) - pos(from), lane, past: e.end <= now }
	})
	const h = hours(now)
	return { ticks, boxes, lanes: Math.max(1, free.length), now: h >= first && h <= last ? pos(h) : null }
}
