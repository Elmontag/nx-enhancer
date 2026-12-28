// SPDX-FileCopyrightText: 2026 NX Enhancer contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Quick capture and the palette: every kind of entry, where it lands and how it is written.
import type { Page } from '@playwright/test'
import type { Instance } from './env'

import { occ, USERS } from './env'
import { api, expect, open, test } from './fixtures'

test.describe.configure({ mode: 'serial' })

const HOME = `/calendars/${USERS.user}/`
const LISTS = [['nxe-e2e-list-a', 'VTODO', 'E2E first'], ['nxe-e2e-list-b', 'VTODO', 'E2E chosen'], ['nxe-e2e-cal', 'VEVENT', 'E2E work']] as const

/** WebDAV as the person signed in. */
function dav(page: Page, method: string, path: string, body?: string, headers: Record<string, string> = {}) {
	return page.evaluate(async ([method, path, body, headers]) => {
		const r = await fetch('/remote.php/dav' + path, { method, body, headers: { requesttoken: (window as unknown as { OC: { requestToken: string } }).OC.requestToken, 'Content-Type': 'application/xml', ...headers } })
		return { status: r.status, text: await r.text() }
	}, [method, path, body, headers] as const)
}
/** Deck's REST API; null for an empty answer. */
function deck<T>(page: Page, method: string, path: string, body?: unknown) {
	return page.evaluate(async ([method, path, body]) => {
		const r = await fetch('/index.php/apps/deck/api/v1.0' + path, { method, headers: { 'OCS-APIRequest': 'true', 'Content-Type': 'application/json', requesttoken: (window as unknown as { OC: { requestToken: string } }).OC.requestToken }, body: body === undefined ? undefined : JSON.stringify(body) })
		return r.ok ? r.json().catch(() => null) : Promise.reject(new Error(method + ' ' + path + ': ' + r.status))
	}, [method, path, body] as const) as Promise<T>
}
/** Sets a preference of another app, or removes it. */
function prefer(instance: Instance, app: string, key: string, value: string | null) {
	occ(instance, value === null ? ['user:setting', '--delete', USERS.user, app, key] : ['user:setting', USERS.user, app, key, value])
}
/** Calendar objects that hold a text, over all calendars of the test account. */
async function find(page: Page, calendar: string, title: string) {
	const comp = calendar.includes('list') ? 'VTODO' : 'VEVENT'
	const r = await dav(page, 'REPORT', HOME + calendar + '/', `<c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><c:calendar-data/></d:prop><c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="${comp}"/></c:comp-filter></c:filter></c:calendar-query>`, { Depth: '1' })
	return r.text.split('<d:response>').find((x) => x.includes(title)) ?? ''
}
const widget = (page: Page) => page.locator('[data-nxe-widget="nxenhancer-capture"]')
/** Chooses the kind, types, and returns the hint; Enter saves. */
async function capture(page: Page, kind: string, text: string) {
	const w = widget(page)
	await w.locator('.nxe-cap__sel button').first().click()
	await page.getByRole('menuitemradio', { name: kind }).first().click()
	await w.locator('#nxe-capture-text').fill(text)
	return w.locator('.nxe-cap__hint')
}
/** Tomorrow as in a calendar object. */
function tomorrow() {
	const d = new Date(Date.now() + 86_400_000)
	return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(d).replace(/-/g, '')
}

test.beforeEach(async ({ userPage: page, instance }) => {
	await open(page, '/apps/dashboard/')
	for (const [id, comp, name] of LISTS) {
		// they stay for the next run: Nextcloud lets an account create ten calendars an hour
		if ((await dav(page, 'PROPFIND', HOME + id + '/', undefined, { Depth: '0' })).status === 207) {
			continue
		}
		const r = await dav(page, 'MKCALENDAR', HOME + id + '/', `<?xml version="1.0"?><c:mkcalendar xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:set><d:prop><d:displayname>${name}</d:displayname><c:supported-calendar-component-set><c:comp name="${comp}"/></c:supported-calendar-component-set></d:prop></d:set></c:mkcalendar>`)
		expect(r.status).toBe(201)
	}
	prefer(instance, 'tasks', 'various_defaultCalendarId', 'nxe-e2e-list-b')
	prefer(instance, 'dav', 'defaultCalendar', 'nxe-e2e-cal')
	prefer(instance, 'calendar', 'timezone', null)
	// lists are asked for once per page
	await open(page, '/apps/dashboard/')
})
test.afterEach(async ({ userPage: page, instance }) => {
	for (const [app, key] of [['tasks', 'various_defaultCalendarId'], ['dav', 'defaultCalendar'], ['calendar', 'timezone']] as const) {
		prefer(instance, app, key, null)
	}
	for (const [id] of LISTS) {
		const all = (await dav(page, 'PROPFIND', HOME + id + '/', undefined, { Depth: '1' })).text
		for (const [, href] of all.matchAll(/<d:href>\/remote\.php\/dav([^<]+\.ics)<\/d:href>/g)) {
			await dav(page, 'DELETE', href!)
		}
	}
	await api(page, 'PUT', 'apps/nxenhancer/api/v1/user/config', { values: { capture_kind: '', capture_board: 0 } })
})

test('a task goes to the default list of Tasks and is due in UTC, as from Tasks', async ({ userPage: page }) => {
	const title = 'E2E Steuer ' + Date.now()
	const hint = await capture(page, 'Task', title + ' tomorrow 11:00')
	await expect(hint).toContainText(/due/)
	await page.keyboard.press('Enter')
	await expect(hint).toContainText('saved in “E2E chosen”')
	const at = new Date(`${tomorrow().replace(/(\d{4})(\d\d)(\d\d)/, '$1-$2-$3')}T11:00`)
	expect(await find(page, 'nxe-e2e-list-b', title)).toContain('DUE:' + at.toISOString().replace(/[-:]|\.\d+/g, ''))
	expect(await find(page, 'nxe-e2e-list-a', title)).toBe('')
})

test('the message about a saved entry leaves by itself, but not under the pointer; an error stays', async ({ userPage: page }) => {
	test.setTimeout(120_000)
	const hint = await capture(page, 'Task', 'E2E Meldung ' + Date.now())
	await page.keyboard.press('Enter')
	await expect(hint).toContainText('saved in')
	await hint.locator('a').hover()
	await page.waitForTimeout(9500)
	await expect(hint).toContainText('saved in')
	await page.mouse.move(2, 2)
	await page.waitForTimeout(5000)
	await expect(hint, 'long enough to read and to open it').toContainText('saved in')
	await expect(hint).toHaveText('', { timeout: 6000 })
	// nothing was saved: that must not go unnoticed
	await page.route(/\/remote\.php\/dav\/calendars\//, (route) => (route.request().method() === 'PUT' ? route.abort() : route.continue()))
	await widget(page).locator('#nxe-capture-text').fill('E2E Fehler ' + Date.now())
	await page.keyboard.press('Enter')
	await expect(hint).toContainText('Could not save')
	await page.waitForTimeout(9500)
	await expect(hint).toContainText('Could not save')
	await widget(page).locator('#nxe-capture-text').fill('E2E Fehler weiter')
	await expect(hint).not.toContainText('Could not save')
})

test('an event goes to the default calendar with the time zone of the device; days have none', async ({ userPage: page }) => {
	const title = 'E2E Zahnarzt ' + Date.now()
	const hint = await capture(page, 'Event', title + ' tomorrow 11:00')
	await page.keyboard.press('Enter')
	await expect(hint).toContainText('saved in “E2E work”')
	const ics = await find(page, 'nxe-e2e-cal', title)
	expect(ics).toContain(`DTSTART;TZID=Europe/Berlin:${tomorrow()}T110000`)
	expect(ics).toContain('BEGIN:VTIMEZONE')
	// the message about the last entry makes room for the hint of the next one
	const day = 'E2E Urlaub ' + Date.now()
	await widget(page).locator('#nxe-capture-text').fill(day + ' tomorrow')
	await expect(hint).toContainText(/^Event on/)
	await page.keyboard.press('Enter')
	await expect(hint).toContainText('saved in')
	expect(await find(page, 'nxe-e2e-cal', day)).toContain(`DTSTART;VALUE=DATE:${tomorrow()}`)
})

test('an event keeps the end that was typed, and the hint says so before', async ({ userPage: page }) => {
	const title = 'E2E Team ' + Date.now()
	const hint = await capture(page, 'Event', title)
	await expect(hint, 'without a day').toContainText('today, all day')
	await widget(page).locator('#nxe-capture-text').fill(title + ' tomorrow 2-3:30 pm')
	await expect(hint).toContainText(/^Event on .*2:00.*3:30/)
	await page.keyboard.press('Enter')
	await expect(hint).toContainText('saved in “E2E work”')
	const ics = await find(page, 'nxe-e2e-cal', title)
	expect(ics).toContain(`DTSTART;TZID=Europe/Berlin:${tomorrow()}T140000`)
	expect(ics).toContain(`DTEND;TZID=Europe/Berlin:${tomorrow()}T153000`)
})

test('the zone chosen in Calendar counts, also from the palette', async ({ userPage: page, instance }) => {
	prefer(instance, 'calendar', 'timezone', 'America/New_York')
	const title = 'E2E Palette ' + Date.now()
	await page.keyboard.press('Control+k')
	await page.locator('#nxe-palette input').fill(title + ' tomorrow 11:00')
	await page.getByRole('button', { name: /New event/ }).click()
	await expect(page.locator('.nxe-pal__result')).toContainText('Event saved in “E2E work”')
	expect(await find(page, 'nxe-e2e-cal', title)).toContain(`DTSTART;TZID=America/New_York:${tomorrow()}T110000`)
})

test('a note is saved as typed', async ({ userPage: page }) => {
	const text = 'E2E Einkauf ' + Date.now() + ' a/b: Milch?'
	const hint = await capture(page, 'Note', text)
	await page.keyboard.press('Enter')
	await expect(hint).toContainText('saved')
	const id = Number(/\/note\/(\d+)/.exec(await hint.locator('a').getAttribute('href') ?? '')?.[1])
	const notes = (method: string) => page.evaluate(async ([method, id]) => (await fetch('/index.php/apps/notes/api/v1/notes/' + id, { method, headers: { requesttoken: (window as unknown as { OC: { requestToken: string } }).OC.requestToken } })).text(), [method, id] as const)
	try {
		expect(JSON.parse(await notes('GET')).content).toBe(text)
	} finally {
		await notes('DELETE')
	}
})

test('a card: the board is named while typing, can be chosen, and the choice stays; a day is due when it ends', async ({ userPage: page }) => {
	const made: number[] = []
	try {
		for (const name of ['E2E Board A', 'E2E Board B']) {
			const b = await deck<{ id: number }>(page, 'POST', '/boards', { title: name, color: '336699' })
			made.push(b.id)
		}
		await deck(page, 'POST', `/boards/${made[1]}/stacks`, { title: 'E2E Later', order: 2 })
		await deck(page, 'POST', `/boards/${made[1]}/stacks`, { title: 'E2E Inbox', order: 1 })
		const hint = await capture(page, 'Card', 'E2E Karte today')
		await expect(hint).toContainText(/due .* · Board: /)
		const pick = async (name: string) => {
			await widget(page).locator('.nxe-cap__sel button').first().click()
			const row = page.getByRole('menuitemradio', { name })
			await expect(row).toBeVisible()
			// icon and text of an entry share one line
			expect(await row.evaluate((e) => {
				const mid = (r: DOMRect) => r.top + r.height / 2
				return Math.abs(mid(e.querySelector('svg')!.getBoundingClientRect()) - mid(e.getBoundingClientRect()))
			})).toBeLessThan(2)
			await row.click()
		}
		// a board without a list says so
		await pick('E2E Board A')
		await page.keyboard.press('Enter')
		await expect(hint).toContainText('“E2E Board A” has no list yet')
		await pick('E2E Board B')
		await expect(hint).toContainText('Board: E2E Board B')
		await page.keyboard.press('Enter')
		await expect(hint).toContainText('saved in “E2E Board B › E2E Inbox”')
		const stacks = await deck<Array<{ title: string, cards?: Array<{ title: string, duedate: string }> }>>(page, 'GET', `/boards/${made[1]}/stacks`)
		const card = stacks.find((s) => s.title === 'E2E Inbox')!.cards![0]!
		expect(card.title).toBe('E2E Karte')
		expect(new Date(card.duedate).getTime(), 'not overdue at once').toBeGreaterThan(Date.now())
		await page.waitForTimeout(800) // saving the choice is merged for a moment
		await open(page, '/apps/dashboard/')
		await widget(page).locator('#nxe-capture-text').fill('E2E zweite')
		await expect(hint).toContainText('Board: E2E Board B')
	} finally {
		for (const id of made) {
			await deck(page, 'DELETE', `/boards/${id}`)
		}
	}
})
