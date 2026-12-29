/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { CalEvent } from '../common/caldav'

import { day0 } from '../common/days'

const FIRST = 8
const LAST = 22
/** Shorter events are drawn this long (hours), so there is something to read and to hit; on a bar grown beyond its usual hours this share of it. */
const SHORTEST = 0.75
const SHARE = 0.075

export interface RibbonView {
	ticks: Array<{ h: number, at: number }>
	/** running: begun and not over yet; done: how much of its box lies behind now, in percent; before, after: the event began before today, goes on after today */
	boxes: Array<{ e: CalEvent, left: number, width: number, lane: number, past: boolean, running: boolean, done: number, before: boolean, after: boolean }>
	lanes: number
	/** hours the bar covers */
	span: number
	now: number | null
}

const hours = (d: Date) => d.getHours() + d.getMinutes() / 60

/**
 * Positions (in percent) for the timeline of a day: a label every two hours, events side by
 * side in as many lanes as overlap, the current time. The bar grows for what begins or ends
 * today outside of its hours. An event across midnight only counts with its end that is today;
 * on the other side it runs to the edge of the bar, or every trip would stretch it to 24 hours.
 *
 * @param events events with a time that touch the day
 * @param now the current time
 * @param until the bar reaches at least to this hour
 */
export function ribbon(events: CalEvent[], now: Date, until = LAST): RibbonView {
	const d0 = day0(now)
	const d1 = day0(now, 1)
	const spans = events.map((e) => {
		const before = e.start < d0
		const after = e.end > d1
		return { e, before, after, a: before ? 0 : hours(e.start), b: e.end >= d1 ? 24 : hours(e.end) }
	})
	// two hours of room at least for what comes from yesterday or goes on tomorrow
	let first = Math.min(FIRST, ...spans.map((s) => s.before ? Math.max(0, Math.ceil(s.b) - 2) : Math.floor(s.a)))
	let last = Math.max(until, ...spans.map((s) => s.after ? Math.floor(s.a) + 2 : Math.ceil(s.b)))
	first -= first % 2
	last = Math.min(24, last + last % 2)
	const shortest = last - first > LAST - FIRST ? SHARE * (last - first) : SHORTEST
	const h = hours(now)
	const pos = (h: number) => ((h - first) / (last - first)) * 100
	const ticks: RibbonView['ticks'] = []
	for (let h = first; h <= last; h += 2) {
		ticks.push({ h, at: pos(h) })
	}
	// lanes follow the real times: an event that starts when another ends shares its lane
	const free: number[] = []
	const placed = spans.sort((x, y) => x.a - y.a || y.b - x.b).map(({ e, a, b, before, after }) => {
		let lane = free.findIndex((until) => until <= a)
		if (lane < 0) {
			lane = free.length
		}
		// an event without a duration still takes its minute, so nothing is drawn onto it
		const until = Math.max(b, a + 1 / 60)
		free[lane] = until
		return { e, a, b: until, lane, before, after }
	})
	// a short event is drawn longer so it can be read and hit, but never into the next one of its lane
	const boxes = placed.map(({ e, a, b, lane, before, after }, i) => {
		const next = Math.min(last, ...placed.filter((o, j) => j !== i && o.lane === lane && o.a >= b).map((o) => o.a))
		const from = Math.max(first, Math.min(a, last - shortest))
		const end = Math.max(Math.min(b, last), Math.min(next, from + shortest))
		const running = e.start <= now && now < e.end
		return { e, left: pos(from), width: pos(end) - pos(from), lane, past: e.end <= now, running, done: running ? Math.max(0, Math.min(100, ((h - from) / (end - from)) * 100)) : 0, before, after }
	})
	return { ticks, boxes, lanes: Math.max(1, free.length), span: last - first, now: h >= first && h <= last ? pos(h) : null }
}
