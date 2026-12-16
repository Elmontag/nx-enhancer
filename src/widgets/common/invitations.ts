/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { components, date, fold, parseLine, prop, text, unfold, utcStamp } from '../today/ics'
import { calendars, davPath, query } from './caldav'
import { dav, ocs } from '@/shared/api'

export interface Invitation { href: string, etag: string | null, title: string, start: Date | null, allDay: boolean, from: string }

let mails: Promise<string[]> | null = null

/** The person's e-mail addresses (primary and additional), lower case. */
export function myAddresses(): Promise<string[]> {
	mails ??= ocs<{ email?: unknown, additional_mail?: unknown }>('GET', 'cloud/user').then((u) => {
		const list = [u?.email, ...(Array.isArray(u?.additional_mail) ? u.additional_mail : [])]
		return list.filter((m): m is string => typeof m === 'string' && m.includes('@')).map((m) => m.toLowerCase())
	}).catch(() => [])
	return mails
}

const isMine = (value: string, mine: string[]) => mine.some((m) => value.toLowerCase().replace(/^mailto:/, '') === m)

/**
 * Events of the next 60 days someone else organizes and the person has not answered yet.
 */
export async function invitations(): Promise<Invitation[]> {
	const mine = await myAddresses()
	if (!mine.length) {
		return []
	}
	const now = new Date()
	const until = new Date(now.getTime() + 60 * 86400000)
	const range = `<c:time-range start="${utcStamp(now)}" end="${utcStamp(until)}"/>`
	const cals = (await calendars()).filter((c) => c.comps.includes('VEVENT') && c.writable && !c.generated)
	const results = await Promise.all(cals.map((c) => query(c, 'VEVENT', range, null).catch(() => [])))
	const out: Invitation[] = []
	for (const r of results.flat()) {
		const ev = components(r.data, 'VEVENT')[0]
		const org = ev && prop(ev, 'ORGANIZER')
		if (!ev || !org || isMine(org.value, mine)) {
			continue
		}
		const me = ev.filter((p) => p.name === 'ATTENDEE' && isMine(p.value, mine))
		if (!me.length || (me[0]!.params.PARTSTAT ?? 'NEEDS-ACTION').toUpperCase() !== 'NEEDS-ACTION') {
			continue
		}
		const s = date(prop(ev, 'DTSTART'))
		out.push({
			href: r.href,
			etag: r.etag,
			title: text(prop(ev, 'SUMMARY')?.value) || '…',
			start: s?.date ?? null,
			allDay: !!s?.allDay,
			from: (org.params.CN ?? '').replace(/^"|"$/g, '') || org.value.replace(/^mailto:/i, ''),
		})
	}
	return out.sort((a, b) => +(a.start ?? 0) - +(b.start ?? 0))
}

/**
 * The calendar object with the person's answer set to "accepted".
 *
 * @param data iCalendar text
 * @param mine the person's addresses
 */
export function accepted(data: string, mine: string[]): string {
	return unfold(data).split(/\r?\n/).map((line) => {
		const p = /^ATTENDEE[;:]/i.test(line) ? parseLine(line) : null
		if (!p || !isMine(p.value, mine)) {
			return line
		}
		const updated = /PARTSTAT=/i.test(line) ? line.replace(/PARTSTAT=[^;:]+/i, 'PARTSTAT=ACCEPTED') : line.replace(/^ATTENDEE/i, 'ATTENDEE;PARTSTAT=ACCEPTED')
		return fold(updated.replace(/;RSVP=TRUE/i, ''))
	}).join('\r\n')
}

/**
 * Accepts an invitation; the server sends the answer to the organizer.
 *
 * @param inv the invitation
 */
export async function accept(inv: Invitation): Promise<void> {
	const r = await dav('GET', davPath(inv.href))
	await dav('PUT', davPath(inv.href), accepted(r.text, await myAddresses()), { 'Content-Type': 'text/calendar; charset=utf-8', 'If-Match': r.etag ?? inv.etag ?? '*' })
}
