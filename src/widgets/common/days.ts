/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { CalEvent } from './caldav'

import { generateUrl } from '@nextcloud/router'
import { locale, t } from '@/shared/l10n'

/**
 * Midnight of a day, optionally some days later.
 *
 * @param d day
 * @param add days to add
 */
export const day0 = (d: Date, add = 0): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate() + add)
export const sameDay = (a: Date, b: Date): boolean => a.toDateString() === b.toDateString()
export const hm = (d: Date): string => d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })

/**
 * A day in words, seen from now: today, tomorrow, a weekday within a week, else the date.
 *
 * @param d day
 * @param now the current time
 */
export function dayText(d: Date, now: Date): string {
	if (sameDay(d, now)) {
		return t('today')
	}
	if (sameDay(d, day0(now, 1))) {
		return t('tomorrow')
	}
	return d < day0(now, 7) && d > now
		? d.toLocaleDateString(locale(), { weekday: 'long' })
		: d.toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' })
}

/**
 * How long something is overdue, in words: says that it is late without relying on color.
 *
 * @param d the day it was due
 * @param now the current time
 */
export function sinceText(d: Date, now: Date): string {
	return sameDay(d, day0(now, -1))
		? t('since yesterday')
		: t('since {day}', { day: d.toLocaleDateString(locale(), { day: 'numeric', month: 'short' }) })
}

/**
 * Day view of the Calendar app for an event.
 *
 * @param e event
 */
export const eventHref = (e: CalEvent): string => generateUrl('/apps/calendar/timeGridDay/{day}', { day: `${e.start.getFullYear()}-${String(e.start.getMonth() + 1).padStart(2, '0')}-${String(e.start.getDate()).padStart(2, '0')}` })
