import axios from '@nextcloud/axios'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { boards, createCard, pickBoard } from '@/widgets/capture/deck'
import { createItem, eventCalendar, taskList } from '@/widgets/common/caldav'
import { forgetAll } from '@/widgets/common/sources'
import { zone } from '@/widgets/common/timezone'

vi.mock('@nextcloud/auth', async (o) => ({ ...await o<object>(), getCurrentUser: () => ({ uid: 'anna', displayName: 'Anna', isAdmin: false }) }))

const cal = (key: string, comp: string, order: number, more = '') => `<d:response><d:href>/remote.php/dav/calendars/anna/${key}/</d:href><d:propstat><d:prop><d:displayname>${key}</d:displayname><d:resourcetype><d:collection/><c:calendar/></d:resourcetype><c:supported-calendar-component-set><c:comp name="${comp}"/></c:supported-calendar-component-set><x:calendar-order>${order}</x:calendar-order>${more}<d:current-user-privilege-set><d:privilege><${key.startsWith('ro') ? 'read' : 'write'}/></d:privilege></d:current-user-privilege-set></d:prop></d:propstat></d:response>`
const multi = (s: string) => `<d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav" xmlns:x="http://apple.com/ns/ical/" xmlns:o="http://owncloud.org/ns">${s}</d:multistatus>`

/**
 * A server with these calendars and settings; returns what was written.
 *
 * @param o what it answers
 * @param o.list calendars
 * @param o.tasks default list of Tasks
 * @param o.standard default calendar
 * @param o.zone zone chosen in Calendar
 */
function server(o: { list?: string, tasks?: string, standard?: string, zone?: string }) {
	const put: string[] = []
	vi.spyOn(axios, 'request').mockImplementation(async (r) => {
		const url = String(r.url)
		const ok = (data: unknown) => ({ data, headers: {}, status: 200 }) as never
		if (r.method === 'PUT') {
			put.push(String(r.data))
			return ok('')
		}
		if (url.includes('/user/targets')) {
			if (o.tasks === undefined && o.zone === undefined) {
				throw new Error('500')
			}
			return ok({ ocs: { data: { timezone: o.zone ?? '', taskList: o.tasks ?? '' } } })
		}
		if (url.includes('/principals/')) {
			return ok(multi(`<d:response><d:propstat><d:prop><c:schedule-default-calendar-URL>${o.standard ? `<d:href>${o.standard}</d:href>` : ''}</c:schedule-default-calendar-URL></d:prop></d:propstat></d:response>`))
		}
		return ok(multi(o.list ?? ''))
	})
	return put
}

// happy-dom knows no XML namespaces: the name without its prefix has to do
const sample = new DOMParser().parseFromString('<a/>', 'application/xml')
for (const start of [sample, sample.documentElement]) {
	let proto = Object.getPrototypeOf(start)
	while (!Object.hasOwn(proto, 'getElementsByTagNameNS')) {
		proto = Object.getPrototypeOf(proto)
	}
	proto.getElementsByTagNameNS = function(this: ParentNode, _ns: string | null, name: string) {
		return [...this.querySelectorAll('*')].filter((e) => e.tagName.toLowerCase().replace(/^.*:/, '') === name.toLowerCase()) as never
	}
}

afterEach(() => {
	forgetAll()
	vi.restoreAllMocks()
})

describe('where new entries go', () => {
	const lists = cal('admin', 'VTODO', 2) + cal('zuerst', 'VTODO', 1) + cal('privat', 'VTODO', 3) + cal('ro-liste', 'VTODO', 0)
	it.each([
		['the default list of Tasks', 'privat', 'privat'],
		['the first in the order of Tasks without one', '', 'zuerst'],
		['the first if the default list is gone', 'weg', 'zuerst'],
		['the first if the default list is read-only', 'ro-liste', 'zuerst'],
		['the first if there is no answer', undefined, 'zuerst'],
	])('tasks: %s', async (_name, tasks, key) => {
		server({ list: lists, tasks })
		expect((await taskList('Tasks')).key).toBe(key)
	})
	it('events: the default calendar, else the first one shown', async () => {
		const list = cal('versteckt', 'VEVENT', 0, '<o:calendar-enabled>0</o:calendar-enabled>') + cal('personal', 'VEVENT', 1) + cal('arbeit', 'VEVENT', 2)
		server({ list, standard: '/remote.php/dav/calendars/anna/arbeit' })
		expect((await eventCalendar())?.key).toBe('arbeit')
		forgetAll()
		server({ list })
		expect((await eventCalendar())?.key).toBe('personal')
		forgetAll()
		server({ list: lists })
		expect(await eventCalendar()).toBeNull()
	})
})

describe('time zone of new entries', () => {
	const target = { href: '/remote.php/dav/calendars/anna/personal/' } as never
	it('an event names the zone chosen in Calendar and brings its definition', async () => {
		const put = server({ zone: 'America/New_York' })
		await createItem(target, 'VEVENT', 'test', new Date(2026, 11, 28, 11, 0), false)
		expect(put[0]).toContain('DTSTART;TZID=America/New_York:20261228T110000\r\nDTEND;TZID=America/New_York:20261228T120000')
		expect(put[0]).toMatch(/VERSION:2\.0[^]*BEGIN:VTIMEZONE\r\nTZID:America\/New_York\r\n[^]*END:VTIMEZONE\r\nBEGIN:VEVENT/)
	})
	it('days have no zone, tasks are due in UTC as in Tasks', async () => {
		const put = server({ zone: 'Europe/Berlin' })
		const at = new Date(2026, 11, 28, 11, 0)
		await createItem(target, 'VEVENT', 'test', at, true)
		await createItem(target, 'VTODO', 'test', at, false)
		expect(put[0]).toContain('DTSTART;VALUE=DATE:20261228\r\nDTEND;VALUE=DATE:20261229')
		expect(put.join()).not.toContain('TZID')
		expect(put[1]).toContain('DUE:' + at.toISOString().replace(/[-:]|\.\d+/g, ''))
	})
	it('a typed end is kept; the last day of several belongs to the event', async () => {
		const put = server({ zone: 'Europe/Berlin' })
		await createItem(target, 'VEVENT', 'test', new Date(2026, 11, 28, 14, 0), false, new Date(2026, 11, 28, 16, 30))
		await createItem(target, 'VEVENT', 'test', new Date(2026, 11, 24), true, new Date(2026, 11, 27))
		expect(put[0]).toContain('DTSTART;TZID=Europe/Berlin:20261228T140000\r\nDTEND;TZID=Europe/Berlin:20261228T163000')
		expect(put[1]).toContain('DTSTART;VALUE=DATE:20261224\r\nDTEND;VALUE=DATE:20261228')
	})
	it('UTC and unknown zones are written in UTC', () => {
		expect(zone('UTC')).toBeNull()
		expect(zone('Nowhere/Land')).toBeNull()
		expect(zone('Europe/Berlin')?.id).toBe('Europe/Berlin')
	})
})

describe('cards for Deck', () => {
	const team = { id: 1, title: 'Team', owner: 'ben' }
	const own = { id: 2, title: 'Meins', owner: 'anna' }
	it('go to the chosen board, else to one of your own, to a shared one only without any', () => {
		expect(pickBoard([team, own], 1, 'anna')).toBe(team)
		expect(pickBoard([team, own], 0, 'anna')).toBe(own)
		expect(pickBoard([team, own], 99, 'anna')).toBe(own)
		expect(pickBoard([team], 0, 'anna')).toBe(team)
		expect(pickBoard([], 0, 'anna')).toBeNull()
	})
	it('only boards that take cards are offered', async () => {
		vi.spyOn(axios, 'get').mockResolvedValue({ data: [{ id: 1, title: 'a', archived: true }, { id: 2, title: 'b', deletedAt: 5 }, { id: 3, title: 'c', permissions: { PERMISSION_EDIT: false } }, { id: 4, title: 'd', owner: { uid: 'anna' }, permissions: { PERMISSION_EDIT: true } }] })
		expect(await boards()).toEqual([{ id: 4, title: 'd', owner: 'anna' }])
	})
	it('a card for a day is due when the day ends', async () => {
		vi.spyOn(axios, 'get').mockResolvedValue({ data: [{ id: 8, title: 'Later', order: 2 }, { id: 7, title: 'To do', order: 1 }] })
		const post = vi.spyOn(axios, 'post').mockResolvedValue({ data: { id: 5 } })
		expect((await createCard(own, 'x', new Date(2026, 11, 28), true))?.place).toBe('Meins › To do')
		expect(post.mock.calls[0]![1]).toMatchObject({ duedate: new Date(2026, 11, 28, 23, 59).toISOString() })
		vi.spyOn(axios, 'get').mockResolvedValue({ data: [] })
		expect(await createCard(own, 'x', null, false)).toBeNull()
	})
})
