/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { CalEvent } from '../common/caldav'

import { day0 } from '../common/days'

/**
 * Whether an event takes all of today: all-day ones, and those with times on the days in between.
 *
 * @param e the event
 * @param now the current time
 */
export const takesDay = (e: CalEvent, now: Date): boolean => e.allDay || (e.start <= day0(now) && e.end >= day0(now, 1))

export interface Agenda {
	/** everything that touches today, for the all-day line and the bar */
	today: CalEvent[]
	/** today's timed events that have not begun yet, the first one first */
	next: CalEvent[]
	/** what begins tomorrow, all-day ones first */
	tomorrow: CalEvent[]
}

/**
 * Sorts loaded events into today, later today and tomorrow.
 *
 * @param events events of today and tomorrow
 * @param now the current time
 */
export function agenda(events: CalEvent[], now: Date): Agenda {
	const d0 = day0(now)
	const d1 = day0(now, 1)
	const d2 = day0(now, 2)
	const byStart = (a: CalEvent, b: CalEvent) => Number(b.allDay) - Number(a.allDay) || a.start.getTime() - b.start.getTime()
	const today = events.filter((e) => e.start < d1 && (e.end > d0 || e.start >= d0))
	return {
		today,
		next: today.filter((e) => !e.allDay && e.start > now).sort(byStart),
		tomorrow: events.filter((e) => e.start >= d1 && e.start < d2).sort(byStart),
	}
}

/**
 * When an event of today begins, in words: soon ones count down, later ones have no words.
 *
 * @param e the event
 * @param now the current time
 * @return minutes until it begins, when that is less than an hour, else null
 */
export function minutesUntil(e: CalEvent, now: Date): number | null {
	const m = Math.ceil((e.start.getTime() - now.getTime()) / 60_000)
	return m > 0 && m < 60 ? m : null
}
