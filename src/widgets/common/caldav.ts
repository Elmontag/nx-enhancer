/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { calendarObject, completeTodo, component, date, dateStamp, escapeText, prop, text, utcStamp, wallStamp } from '../today/ics'
import { uid } from './context'
import { forget, shared } from './sources'
import { dav, encodePath, ocs } from '@/shared/api'

const DAV = 'DAV:'
const CAL = 'urn:ietf:params:xml:ns:caldav'

export interface Calendar {
	href: string
	key: string
	name: string
	color: string
	comps: string[]
	enabled: boolean
	writable: boolean
	generated: boolean
	/** place in the lists of Calendar and Tasks */
	order: number
}

export interface CalEvent {
	id: string
	title: string
	start: Date
	end: Date
	allDay: boolean
	location: string
	/** link to join (Talk, or another https meeting link from the event) */
	link: string | null
	calendar: Calendar
}

export interface CalTask {
	href: string
	etag: string | null
	title: string
	due: Date | null
	calendar: Calendar
}

/**
 *
 * @param s
 */
function xml(s: string): Document {
	return new DOMParser().parseFromString(s, 'application/xml')
}
const tags = (n: ParentNode & { getElementsByTagNameNS: Document['getElementsByTagNameNS'] }, ns: string, name: string) => [...n.getElementsByTagNameNS(ns, name)]
const textOf = (n: Element, ns: string, name: string) => n.getElementsByTagNameNS(ns, name)[0]?.textContent ?? ''

/** The user's calendars and task lists, as CalDAV lists them (with the user's own rights). */
export function calendars(): Promise<Calendar[]> {
	return shared('calendars', () => {
		const body = '<d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav" xmlns:x="http://apple.com/ns/ical/" xmlns:o="http://owncloud.org/ns"><d:prop><d:displayname/><d:resourcetype/><c:supported-calendar-component-set/><x:calendar-color/><x:calendar-order/><o:calendar-enabled/><d:current-user-privilege-set/></d:prop></d:propfind>'
		return dav('PROPFIND', '/calendars/' + encodePath(uid()) + '/', body, { Depth: '1', 'Content-Type': 'application/xml' }).then((r) => {
			return tags(xml(r.text), DAV, 'response').map((res) => {
				const href = textOf(res, DAV, 'href')
				const isCal = res.getElementsByTagNameNS(CAL, 'calendar').length > 0
				if (!isCal) {
					return null
				}
				const privs = tags(res, DAV, 'privilege').map((p) => p.firstElementChild?.localName ?? '')
				const key = href.replace(/\/+$/, '').split('/').pop() ?? href
				const cal: Calendar = {
					href,
					key,
					name: textOf(res, DAV, 'displayname') || key,
					color: /^#[0-9a-f]{6}/i.exec(textOf(res, 'http://apple.com/ns/ical/', 'calendar-color'))?.[0] ?? '',
					comps: tags(res, CAL, 'comp').map((c) => c.getAttribute('name') ?? ''),
					enabled: textOf(res, 'http://owncloud.org/ns', 'calendar-enabled') !== '0',
					writable: privs.some((p) => p === 'write' || p === 'write-content' || p === 'all'),
					generated: /app-generated--/.test(href),
					order: Number(textOf(res, 'http://apple.com/ns/ical/', 'calendar-order')) || 0,
				}
				return cal
			}).filter((c): c is Calendar => !!c)
		})
	})
}

/**
 *
 */
export function resetCalendars(): void {
	forget('calendars')
}

/**
 * Path below /remote.php/dav for a CalDAV href.
 *
 * @param href href as the server returns it
 */
export function davPath(href: string): string {
	// hrefs come as /remote.php/dav/calendars/…; dav() expects the part after /remote.php/dav
	const i = href.indexOf('/remote.php/dav')
	return i >= 0 ? href.slice(i + '/remote.php/dav'.length) : href
}

/**
 * calendar-query REPORT on one calendar.
 *
 * @param cal calendar
 * @param comp component to return
 * @param filter inner comp-filter XML
 * @param expand expand recurrences in this range, or null for the stored objects
 */
export async function query(cal: Calendar, comp: 'VEVENT' | 'VTODO', filter: string, expand: [Date, Date] | null): Promise<Array<{ href: string, etag: string | null, data: string }>> {
	const exp = expand ? `<c:expand start="${utcStamp(expand[0])}" end="${utcStamp(expand[1])}"/>` : ''
	const body = `<c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><d:getetag/><c:calendar-data>${exp}</c:calendar-data></d:prop><c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="${comp}">${filter}</c:comp-filter></c:comp-filter></c:filter></c:calendar-query>`
	const r = await dav('REPORT', davPath(cal.href), body, { Depth: '1', 'Content-Type': 'application/xml' })
	return tags(xml(r.text), DAV, 'response').map((res) => ({
		href: textOf(res, DAV, 'href'),
		etag: textOf(res, DAV, 'getetag') || null,
		data: textOf(res, CAL, 'calendar-data'),
	})).filter((x) => x.data)
}

/**
 *
 * @param from
 * @param to
 * @param shown
 */
export async function events(from: Date, to: Date, shown: (c: Calendar) => boolean): Promise<CalEvent[]> {
	const list = (await calendars()).filter((c) => c.comps.includes('VEVENT') && shown(c))
	const range = `<c:time-range start="${utcStamp(from)}" end="${utcStamp(to)}"/>`
	const results = await Promise.all(list.map((c) => query(c, 'VEVENT', range, [from, to]).then((r) => r.map((x) => ({ ...x, c }))).catch(() => [])))
	const out: CalEvent[] = []
	for (const r of results.flat()) {
		// with <expand>, every instance is its own VEVENT
		const raw = r.data
		let rest = raw
		let idx = 0
		while (rest.includes('BEGIN:VEVENT')) {
			const props = component(rest, 'VEVENT')
			rest = rest.slice(rest.indexOf('END:VEVENT') + 10)
			if (!props) {
				break
			}
			const s = date(prop(props, 'DTSTART'))
			if (!s) {
				continue
			}
			const e = date(prop(props, 'DTEND'))
			const end = e?.date ?? new Date(s.date.getTime() + (s.allDay ? 86400000 : 3600000))
			if (end <= from || s.date >= to) {
				continue
			}
			out.push({
				id: r.href + '#' + idx++,
				title: text(prop(props, 'SUMMARY')?.value) || '…',
				start: s.date,
				end,
				allDay: s.allDay,
				location: text(prop(props, 'LOCATION')?.value),
				link: meetingLink([prop(props, 'URL')?.value, text(prop(props, 'LOCATION')?.value), text(prop(props, 'DESCRIPTION')?.value)]),
				calendar: r.c,
			})
		}
	}
	return out.sort((a, b) => +a.start - +b.start)
}

/**
 * Finds a link to join a meeting in the event: a Talk room of this instance first,
 * otherwise the first https link. Only https (or this instance) is ever returned.
 *
 * @param fields
 */
export function meetingLink(fields: Array<string | undefined>): string | null {
	const urls = fields.flatMap((f) => String(f ?? '').match(/https?:\/\/[^\s<>"')]+/g) ?? [])
	const here = window.location.origin
	const talk = urls.find((u) => u.startsWith(here + '/') && /\/call\/[a-z0-9]{4,}/i.test(u))
	if (talk) {
		return talk
	}
	return urls.find((u) => u.startsWith('https://')) ?? null
}

/**
 *
 * @param shown
 */
export async function openTasks(shown: (c: Calendar) => boolean): Promise<CalTask[]> {
	const list = (await calendars()).filter((c) => c.comps.includes('VTODO') && !c.generated && shown(c))
	const filter = '<c:prop-filter name="COMPLETED"><c:is-not-defined/></c:prop-filter>'
	const results = await Promise.all(list.map((c) => query(c, 'VTODO', filter, null).then((r) => r.map((x) => ({ ...x, c }))).catch(() => [])))
	const out: CalTask[] = []
	for (const r of results.flat()) {
		const props = component(r.data, 'VTODO')
		if (!props || /^(COMPLETED|CANCELLED)$/i.test(prop(props, 'STATUS')?.value ?? '')) {
			continue
		}
		out.push({ href: r.href, etag: r.etag, title: text(prop(props, 'SUMMARY')?.value) || '…', due: date(prop(props, 'DUE'))?.date ?? null, calendar: r.c })
	}
	return out
}

/**
 *
 * @param t
 */
export async function completeTask(t: CalTask): Promise<void> {
	const r = await dav('GET', davPath(t.href))
	await dav('PUT', davPath(t.href), completeTodo(r.text), { 'Content-Type': 'text/calendar; charset=utf-8', 'If-Match': r.etag ?? t.etag ?? '*' })
}

/**
 * Calendars an entry can be added to, in the order of Calendar and Tasks.
 *
 * @param comp VEVENT or VTODO
 */
async function writable(comp: 'VEVENT' | 'VTODO'): Promise<Calendar[]> {
	return (await calendars()).filter((c) => c.writable && !c.generated && c.comps.includes(comp)).sort((a, b) => a.order - b.order)
}

/**
 * The calendar for new events: the person's default calendar, else the first one they see.
 */
export async function eventCalendar(): Promise<Calendar | null> {
	const body = '<d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><c:schedule-default-calendar-URL/></d:prop></d:propfind>'
	const [list, chosen] = await Promise.all([
		writable('VEVENT'),
		dav('PROPFIND', '/principals/users/' + encodePath(uid()) + '/', body, { Depth: '0', 'Content-Type': 'application/xml' })
			.then((r) => tags(xml(r.text), CAL, 'schedule-default-calendar-URL')[0]?.textContent?.trim() ?? '', () => ''),
	])
	return list.find((c) => chosen && sameHref(c.href, chosen)) ?? list.find((c) => c.enabled) ?? list[0] ?? null
}

/**
 * Compares two hrefs; servers write them with or without a slash at the end and escape differently.
 *
 * @param a href
 * @param b href
 */
function sameHref(a: string, b: string): boolean {
	const plain = (h: string) => {
		const p = davPath(h).replace(/\/+$/, '')
		try {
			return decodeURIComponent(p)
		} catch {
			return p
		}
	}
	return plain(a) === plain(b)
}

/**
 * The list for new tasks: the default list chosen in Tasks, else the first one as Tasks sorts
 * them. People who never opened Tasks get a list in their own calendar home, as from Tasks.
 *
 * @param name name of a list that has to be created
 */
export async function taskList(name: string): Promise<Calendar> {
	const [own, chosen] = await Promise.all([
		writable('VTODO'),
		ocs<{ taskList?: unknown }>('GET', 'apps/nxenhancer/api/v1/user/targets').then((r) => r?.taskList, () => ''),
	])
	if (own.length) {
		return own.find((c) => c.key === chosen) ?? own[0]!
	}
	const slug = 'tasks-' + Math.random().toString(36).slice(2, 8)
	const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
	const body = `<?xml version="1.0"?><c:mkcalendar xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:set><d:prop><d:displayname>${esc(name)}</d:displayname><c:supported-calendar-component-set><c:comp name="VTODO"/></c:supported-calendar-component-set></d:prop></d:set></c:mkcalendar>`
	await dav('MKCALENDAR', '/calendars/' + encodePath(uid()) + '/' + slug + '/', body, { 'Content-Type': 'application/xml' })
	resetCalendars()
	const created = (await calendars()).find((c) => c.key === slug)
	if (!created) {
		throw new Error('task list not created')
	}
	return created
}

/**
 *
 */
function newId(): string {
	return (crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36)).toUpperCase()
}

/**
 * Saves a new event or task. Events carry their time zone, as from Calendar: a series made of a
 * UTC event would move by an hour when the clocks change. The typed time counts in the zone
 * chosen there. Tasks are due at a moment in UTC, as from Tasks.
 *
 * @param cal calendar or list
 * @param comp VEVENT or VTODO
 * @param title title
 * @param at start or due time
 * @param allDay whether only the day counts
 * @param until end of an event, its last day when only days count; without one it takes an hour or a day
 */
export async function createItem(cal: Calendar, comp: 'VEVENT' | 'VTODO', title: string, at: Date | null, allDay: boolean, until: Date | null = null): Promise<void> {
	const id = newId()
	let zone: string[] = []
	const lines = ['UID:' + id, 'DTSTAMP:' + utcStamp(new Date()), 'CREATED:' + utcStamp(new Date()), 'SUMMARY:' + escapeText(title)]
	if (comp === 'VEVENT') {
		const start = at ?? new Date()
		if (allDay) {
			// the end is the first day that no longer belongs to the event
			const last = until ?? start
			lines.push('DTSTART;VALUE=DATE:' + dateStamp(start), 'DTEND;VALUE=DATE:' + dateStamp(new Date(last.getFullYear(), last.getMonth(), last.getDate() + 1)))
		} else {
			const end = until ?? new Date(start.getTime() + 3600000)
			const tz = await import('./timezone').then((m) => m.eventZone()).catch(() => null)
			if (tz) {
				zone = tz.lines
				lines.push(`DTSTART;TZID=${tz.id}:${wallStamp(start)}`, `DTEND;TZID=${tz.id}:${wallStamp(end)}`)
			} else {
				lines.push('DTSTART:' + utcStamp(start), 'DTEND:' + utcStamp(end))
			}
		}
	} else if (at) {
		lines.push(allDay ? 'DUE;VALUE=DATE:' + dateStamp(at) : 'DUE:' + utcStamp(at))
	}
	await dav('PUT', davPath(cal.href).replace(/\/?$/, '/') + id + '.ics', calendarObject(comp, lines, zone), { 'Content-Type': 'text/calendar; charset=utf-8', 'If-None-Match': '*' })
}
