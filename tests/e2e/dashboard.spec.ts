/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { api, expect, open, test } from './fixtures'

test('header, widgets and no error states', async ({ userPage: page }) => {
	await open(page, '/apps/dashboard/')
	await expect(page.locator('.nxe-hero')).toBeVisible()
	await expect(page.locator('.nxe-hero__title')).toContainText('Erika')
	for (const id of ['today', 'upcoming', 'tasks', 'inbox', 'continue', 'capture', 'notes', 'favorites', 'storage']) {
		await expect(page.locator(`[data-nxe-widget="nxenhancer-${id}"]`)).toBeVisible()
	}
	await page.waitForTimeout(2000)
	await expect(page.locator('.nxe-wb [role="alert"]')).toHaveCount(0)
	// Admin widgets are not even registered for normal accounts
	await expect(page.locator('[data-nxe-widget="nxenhancer-health"]')).toHaveCount(0)
	await expect(page.locator('.nxe-tabs')).toHaveCount(0)
})

test('administrators get a separate tab for admin widgets', async ({ adminPage: page }) => {
	await open(page, '/apps/dashboard/')
	const tabs = page.locator('.nxe-tabs')
	await expect(tabs).toBeVisible()
	await expect(page.locator('[data-nxe-widget="nxenhancer-health"]')).toBeHidden()
	await tabs.getByRole('tab').nth(1).click()
	await expect(page).toHaveURL(/#administration/)
	await expect(page.locator('[data-nxe-widget="nxenhancer-health"]')).toBeVisible()
	await expect(page.locator('[data-nxe-widget="nxenhancer-today"]')).toBeHidden()
	await expect(page.locator('[data-nxe-widget="nxenhancer-health"] .nxe-item').first()).toBeVisible()
	for (const id of ['actions', 'security', 'log', 'design', 'accounts', 'cloudstorage', 'broadcast']) {
		await expect(page.locator(`[data-nxe-widget="nxenhancer-${id}"]`)).toBeVisible()
	}
	await expect(page.locator('.nxe-wb [role="alert"]')).toHaveCount(0)
})

test('one picture behind the page, opaque cards without glass, same head for all widgets', async ({ userPage: page }) => {
	await open(page, '/apps/dashboard/')
	await expect(page.locator('[data-nxe-widget="nxenhancer-today"]')).toBeVisible()
	const look = await page.evaluate(() => {
		const panels = [...document.querySelectorAll<HTMLElement>('#app-dashboard .panel')]
		const bg = (e: Element) => getComputedStyle(e).backgroundColor
		return {
			frame: bg(document.querySelector('#content, #content-vue')!),
			card: (() => {
				const probe = document.createElement('i')
				probe.style.color = 'var(--color-main-background)'
				document.body.append(probe)
				const c = getComputedStyle(probe).color
				probe.remove()
				return c
			})(),
			hard: getComputedStyle(document.body).getPropertyValue('--theme-edge').trim() === '1',
			panels: panels.map((p) => ({ bg: bg(p), blur: getComputedStyle(p).backdropFilter, h2: getComputedStyle(p.querySelector('.panel--header h2')!).fontSize })),
		}
	})
	// soft edge: the picture shows through the frame; hard edge: the frame is a sheet
	expect(/rgba\(.*, 0\)|\/ 0\)|transparent/.test(look.frame)).toBe(!look.hard)
	expect(look.panels.length).toBeGreaterThan(5)
	for (const p of look.panels) {
		expect(p.blur === 'none' || p.blur === '').toBe(true)
		expect(p.bg).toBe(look.card)
		expect(p.h2).toBe('15px')
	}
	// Nextcloud's own widget (Calendar) sits in the same grid as ours
	const cal = page.locator('.panel[data-nxe-id="calendar"]')
	await expect(cal).toHaveAttribute('style', /grid-(column|area)/)
	// head extras of our widgets sit in the card head
	await expect(page.locator('.panel[data-nxe-id="nxenhancer-today"] .panel--header .nxe-ph__more')).toBeVisible()
})

test('header tools: focus hour', async ({ userPage: page }) => {
	await open(page, '/apps/dashboard/')
	const state = page.locator('.nxe-hero__state > button')
	await state.click()
	await page.getByRole('menuitem', { name: 'Focus for 1 hour' }).click()
	await expect(page.locator('.nxe-hero__state .nxe-state')).toHaveAttribute('data-status', 'dnd')
	await state.click()
	await page.getByRole('menuitem', { name: 'End focus' }).click()
	await expect(page.locator('.nxe-hero__state .nxe-state')).not.toHaveAttribute('data-status', 'dnd')
})

test('Today in the header: chosen in the dialog, an event captured above shows on it at once, back to a card', async ({ userPage: page }) => {
	const USER = 'apps/nxenhancer/api/v1/user/config'
	const noon = new Date()
	noon.setHours(12, 0, 0, 0)
	await page.clock.setFixedTime(noon)
	await open(page, '/apps/dashboard/')
	const title = 'E2E Kopf ' + Date.now()
	const today = page.locator('[data-nxe-widget="nxenhancer-today"]')
	const place = async (label: string) => {
		await page.locator('.nxe-hero__more > button').click()
		await page.getByRole('menuitem', { name: 'Customize widgets' }).click()
		const radio = page.locator('.nxe-cust [data-widget="nxenhancer-today"]').getByRole('radio', { name: label })
		await radio.check({ force: true })
		await page.locator('.nxe-cust').getByRole('button', { name: 'Apply' }).click()
		await expect(page.locator('.nxe-cust')).toBeHidden()
	}
	try {
		// from the start: Quick capture in the header, Today a card
		await expect(page.locator('.nxe-hero [data-nxe-widget="nxenhancer-capture"]')).toBeVisible()
		await expect(page.locator('.panel [data-nxe-widget="nxenhancer-today"]')).toBeVisible()
		await place('In the header')
		await expect(page.locator('.nxe-hero [data-nxe-widget="nxenhancer-today"] .nxe-rb__track')).toBeVisible()
		await expect(page.locator('.panel[data-nxe-id="nxenhancer-today"]')).toBeHidden()

		const w = page.locator('[data-nxe-widget="nxenhancer-capture"]')
		await w.locator('.nxe-cap__sel button').first().click()
		await page.getByRole('menuitemradio', { name: 'Event' }).click()
		await w.locator('#nxe-capture-text').fill(title + ' today 2-3:30 pm')
		await w.locator('#nxe-capture-text').press('Enter')
		await expect(w.locator('.nxe-cap__hint')).toContainText('Event saved')
		await expect(today.locator('.nxe-rb__ev', { hasText: title })).toContainText('2:00')

		await page.reload()
		await expect(page.locator('.nxe-hero .nxe-rb__ev', { hasText: title })).toBeVisible()
		await place('Medium')
		await expect(page.locator('.panel[data-nxe-id="nxenhancer-today"] .nxe-rb__ev', { hasText: title })).toBeVisible()
		await expect(page.locator('.nxe-hero .nxe-rb')).toHaveCount(0)
		await expect(page.locator('.panel[data-nxe-id="nxenhancer-today"] .nxe-ph__more')).toBeVisible()
	} finally {
		await api(page, 'PUT', USER, { values: { today_place: null, dashboard_sizes: {}, capture_kind: '' } })
		await page.evaluate(async (title) => {
			const w = window as unknown as { OC: { requestToken: string, getCurrentUser: () => { uid: string } } }
			const headers = { requesttoken: w.OC.requestToken, Depth: '1' }
			const home = `/remote.php/dav/calendars/${encodeURIComponent(w.OC.getCurrentUser().uid)}/personal/`
			const r = await fetch(home, { method: 'REPORT', headers, body: '<c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><c:calendar-data/></d:prop><c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="VEVENT"/></c:comp-filter></c:filter></c:calendar-query>' })
			for (const x of new DOMParser().parseFromString(await r.text(), 'application/xml').getElementsByTagNameNS('DAV:', 'response')) {
				if (x.textContent!.includes(title)) {
					await fetch(x.getElementsByTagNameNS('DAV:', 'href')[0]!.textContent!, { method: 'DELETE', headers })
				}
			}
		}, title)
	}
})

test('the administration sets the place of Today for everyone and can lock it', async ({ adminPage: admin, userPage: page }) => {
	const ADMIN = 'apps/nxenhancer/api/v1/admin/config'
	await open(admin, '/apps/files/')
	const before = (await api(admin, 'GET', ADMIN)).json.ocs.data.values as Record<string, unknown>
	try {
		await api(admin, 'PUT', ADMIN, { values: { today_place: 'header', locked_keys: ['today_place'] } })
		await open(page, '/apps/dashboard/')
		await expect(page.locator('.nxe-hero [data-nxe-widget="nxenhancer-today"]')).toBeVisible()
		await page.locator('.nxe-hero__more > button').click()
		await page.getByRole('menuitem', { name: 'Customize widgets' }).click()
		await expect(page.locator('.nxe-cust [data-widget="nxenhancer-today"] input[type="radio"]')).toHaveCount(1)
		await expect(page.locator('.nxe-cust [data-widget="nxenhancer-capture"] input[type="radio"]')).toHaveCount(5)
	} finally {
		await api(admin, 'PUT', ADMIN, { values: { today_place: before.today_place, locked_keys: before.locked_keys } })
	}
})

test('the header menu lies above the cards, also above the now line of Today (phone)', async ({ userPage: page }) => {
	await page.setViewportSize({ width: 390, height: 844 })
	// the now line only stands between 8 and 22 o'clock: noon of today, whenever the test runs
	const noon = new Date()
	noon.setHours(12, 0, 0, 0)
	await page.clock.setFixedTime(noon)
	await open(page, '/apps/dashboard/')
	await expect(page.locator('[data-nxe-widget="nxenhancer-today"] .nxe-rb__now')).toBeVisible()
	await page.locator('.nxe-hero__more > button').click()
	const items = page.locator('.nxe-hmenu__box [role="menuitem"]')
	await expect(items.first()).toBeVisible()
	// where the line stands depends on the time: put it right below the menu
	await page.evaluate(() => {
		const box = document.querySelector('.nxe-hmenu__box')!.getBoundingClientRect()
		const now = document.querySelector<HTMLElement>('[data-nxe-widget="nxenhancer-today"] .nxe-rb__now')!
		const card = document.querySelector<HTMLElement>('[data-nxe-widget="nxenhancer-today"]')!
		card.scrollIntoView({ block: 'start' })
		now.style.left = `${box.left + box.width / 2 - now.offsetParent!.getBoundingClientRect().left}px`
		now.style.top = '-400px'
		// the line lets clicks through; for the check it has to be hit like any element
		now.style.pointerEvents = 'auto'
	})
	await page.locator('.nxe-hero__more > button').scrollIntoViewIfNeeded()
	// what is really on top at every point of every entry is the menu itself
	const covered = await items.evaluateAll((els) => els.flatMap((el) => {
		const r = el.getBoundingClientRect()
		return [0.1, 0.3, 0.5, 0.7, 0.9].map((f) => document.elementFromPoint(r.left + r.width * f, r.top + r.height / 2))
			.filter((hit) => !hit?.closest('.nxe-hmenu__box'))
			.map((hit) => hit?.className?.toString() ?? 'nothing')
	}))
	expect(covered).toEqual([])
})

test('header menus work with the keyboard and open Nextcloud\'s status dialog', async ({ userPage: page }) => {
	await open(page, '/apps/dashboard/')
	const more = page.locator('.nxe-hero__more > button')
	await more.focus()
	await page.keyboard.press('Enter')
	await expect(page.getByRole('menuitem', { name: 'Customize widgets' })).toBeFocused()
	await page.keyboard.press('ArrowDown')
	await expect(page.getByRole('menuitem', { name: 'Customize widgets' })).not.toBeFocused()
	await page.keyboard.press('Escape')
	await expect(page.getByRole('menuitem')).toHaveCount(0)
	await expect(more).toBeFocused()
	await page.locator('.nxe-hero__state > button').click()
	await page.getByRole('menuitem', { name: 'Set status' }).click()
	await expect(page.getByRole('dialog').filter({ hasText: 'Online status' })).toBeVisible()
})

test('today is a timeline, upcoming events start tomorrow, tasks can be ticked off', async ({ userPage: page }) => {
	await open(page, '/apps/files/')
	const stamp = Date.now()
	const dav = (method: string, file: string, body?: string) => page.evaluate(async ([method, file, body]) => {
		const w = window as unknown as { OC: { requestToken: string, getCurrentUser: () => { uid: string } } }
		const home = `/remote.php/dav/calendars/${encodeURIComponent(w.OC.getCurrentUser().uid)}/`
		const r = await fetch(home + file, { method, body, headers: { requesttoken: w.OC.requestToken, 'Content-Type': 'text/calendar' } })
		return { status: r.status, text: await r.text() }
	}, [method, file, body] as const)
	const day = (add: number) => {
		const d = new Date(Date.now() + add * 86_400_000)
		return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
	}
	const ics = (type: string, uid: string, lines: string[]) => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//e2e//EN', 'BEGIN:' + type, 'UID:' + uid, 'DTSTAMP:20260101T000000Z', ...lines, 'END:' + type, 'END:VCALENDAR', ''].join('\r\n')
	// the calendar "personal" takes events only; the first list that takes tasks
	const list = await page.evaluate(async () => {
		const w = window as unknown as { OC: { requestToken: string, getCurrentUser: () => { uid: string } } }
		const r = await fetch(`/remote.php/dav/calendars/${encodeURIComponent(w.OC.getCurrentUser().uid)}/`, { method: 'PROPFIND', headers: { Depth: '1', requesttoken: w.OC.requestToken }, body: '<d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><c:supported-calendar-component-set/></d:prop></d:propfind>' })
		const all = new DOMParser().parseFromString(await r.text(), 'application/xml').getElementsByTagNameNS('DAV:', 'response')
		const hit = [...all].find((x) => x.innerHTML.includes('VTODO') && !/deck|inbox|outbox/.test(x.getElementsByTagNameNS('DAV:', 'href')[0]!.textContent!))
		return hit?.getElementsByTagNameNS('DAV:', 'href')[0]!.textContent!.replace(/\/$/, '').split('/').pop()
	})
	// a fresh account may have none: its calendar "personal" takes events only
	const tasks = list ?? await page.evaluate(async () => {
		const w = window as unknown as { OC: { requestToken: string, getCurrentUser: () => { uid: string } } }
		const r = await fetch(`/remote.php/dav/calendars/${encodeURIComponent(w.OC.getCurrentUser().uid)}/nxe-e2e-tasks/`, { method: 'MKCALENDAR', headers: { requesttoken: w.OC.requestToken, 'Content-Type': 'application/xml' }, body: '<c:mkcalendar xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:set><d:prop><d:displayname>E2E tasks</d:displayname><c:supported-calendar-component-set><c:comp name="VTODO"/></c:supported-calendar-component-set></d:prop></d:set></c:mkcalendar>' })
		return r.status < 300 ? 'nxe-e2e-tasks' : undefined
	})
	expect(tasks).toBeTruthy()
	const files = ['personal/nxe-e2e-a.ics', 'personal/nxe-e2e-b.ics', `${tasks}/nxe-e2e-c.ics`]
	try {
		expect((await dav('PUT', files[0]!, ics('VEVENT', 'nxe-e2e-a', [`DTSTART;TZID=Europe/Berlin:${day(0)}T130000`, `DTEND;TZID=Europe/Berlin:${day(0)}T140000`, `SUMMARY:Heute ${stamp}`]))).status).toBeLessThan(300)
		expect((await dav('PUT', files[1]!, ics('VEVENT', 'nxe-e2e-b', [`DTSTART;TZID=Europe/Berlin:${day(1)}T100000`, `DTEND;TZID=Europe/Berlin:${day(1)}T113000`, `SUMMARY:Morgen ${stamp}`]))).status).toBeLessThan(300)
		expect((await dav('PUT', files[2]!, ics('VTODO', 'nxe-e2e-c', [`DUE;VALUE=DATE:${day(-400)}`, `SUMMARY:Alt ${stamp}`]))).status).toBeLessThan(300)
		await open(page, '/apps/dashboard/')
		const today = page.locator('[data-nxe-widget="nxenhancer-today"]')
		const next = page.locator('[data-nxe-widget="nxenhancer-upcoming"]')
		const tasks = page.locator('[data-nxe-widget="nxenhancer-tasks"]')
		await expect(today.locator('.nxe-rb__ev', { hasText: `Heute ${stamp}` })).toBeVisible()
		// the bar is today only; tomorrow may show in its own list where the card has room
		await expect(today.locator('.nxe-rb')).not.toContainText(`Morgen ${stamp}`)
		await expect(next.locator('.nxe-item', { hasText: `Morgen ${stamp}` })).toContainText(/tomorrow, 10:00 AM to 11:30 AM/)
		await expect(next).not.toContainText(`Heute ${stamp}`)
		expect(await next.locator('.nxe-item').count()).toBeLessThanOrEqual(5)
		const row = tasks.locator('.nxe-item').first()
		await expect(row).toContainText(`Alt ${stamp}`)
		await expect(row.locator('.is-late')).toHaveText(/^since \w+ \d+$/)
		await row.getByRole('button', { name: /Mark as done/ }).click()
		await expect(tasks).not.toContainText(`Alt ${stamp}`)
		expect((await dav('GET', files[2]!)).text).toContain('STATUS:COMPLETED')
	} finally {
		for (const f of files) {
			await dav('DELETE', f)
		}
	}
})

test('app names unfold on hover and stay out of the way of the keyboard', async ({ userPage: page }) => {
	await open(page, '/apps/files/')
	const item = page.locator('.nxe-rail__item[data-focus="app:files"]')
	const box = (await item.boundingBox())!
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
	const pill = page.locator('.nxe-pill.is-open')
	await expect(pill).toContainText('Files')
	await expect.poll(async () => (await pill.boundingBox())!.width).toBeGreaterThan(box.width + 20)
	await expect(pill).toHaveAttribute('aria-hidden', 'true')
	await expect(pill).toHaveAttribute('tabindex', '-1')
	// the open name speaks for the app: marks of the entry below do not shine through
	await expect(item).toHaveClass(/is-named/)
	expect(await item.evaluate((e) => getComputedStyle(e, '::before').opacity)).toBe('0')
	await page.mouse.move(700, 500)
	await expect(pill).toHaveCount(0)
})

test('as a label the name stands beside the icon, which stays as it is', async ({ userPage: page }) => {
	await open(page, '/apps/files/')
	// a design asks for it; the setting itself is checked with the others in settings.spec.ts
	await page.addStyleTag({ content: ':root { --nxe-rail-names: tag }' })
	await page.evaluate(() => window.dispatchEvent(new Event('nxe:theme')))
	const item = page.locator('.nxe-rail__list .nxe-rail__item:not(.is-active)').first()
	const box = (await item.boundingBox())!
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
	const tag = page.locator('.nxe-tag.is-open')
	await expect(tag).toHaveText((await item.locator('.nxe-rail__label').textContent())!)
	await expect(tag).toHaveCSS('opacity', '1')
	await expect(page.locator('.nxe-pill')).toHaveCount(0)
	await expect(item).not.toHaveClass(/is-named/)
	const label = (await page.locator('.nxe-tag__t').boundingBox())!
	expect(label.x, 'clear of the icon').toBeGreaterThan(box.x + box.width)
	expect(Math.abs(label.y + label.height / 2 - box.y - box.height / 2), 'level with it').toBeLessThan(1)
	// the pointer may go to the label without losing it, and a click there opens the app
	await page.mouse.move(label.x + 10, label.y + label.height / 2, { steps: 8 })
	await page.waitForTimeout(400)
	await expect(tag).toHaveCount(1)
	const href = await item.getAttribute('href')
	await page.mouse.click(label.x + 10, label.y + label.height / 2)
	await page.waitForURL((u) => u.href.includes(href!))
})

test('a second visit shows the last content at once, without a loading state', async ({ userPage: page }) => {
	await page.addInitScript(() => {
		const w = window as unknown as { nxeSpinners: number }
		w.nxeSpinners = 0
		const look = () => {
			w.nxeSpinners += document.querySelectorAll('.nxe-wb__state .loading-icon').length
			requestAnimationFrame(look)
		}
		look()
	})
	const body = page.locator('[data-nxe-widget="nxenhancer-storage"] .nxe-wb')
	await open(page, '/apps/dashboard/')
	await expect(body).toBeVisible()
	await expect(page.locator('.nxe-wb__state .loading-icon')).toHaveCount(0)
	// answers now take their time: what is on screen can only be the remembered content
	await page.route(/\/apps\/nxenhancer\/api\/|\/remote\.php\/dav\//, async (route) => {
		await new Promise((resolve) => setTimeout(resolve, 3000))
		await route.continue().catch(() => undefined)
	})
	await open(page, '/apps/dashboard/')
	await expect(body).toBeVisible()
	expect(await page.evaluate(() => (window as unknown as { nxeSpinners: number }).nxeSpinners)).toBe(0)
	await page.unrouteAll({ behavior: 'ignoreErrors' })
})

test('cards cut by a low window fade out, quick capture has one frame', async ({ userPage: page }) => {
	await page.setViewportSize({ width: 1440, height: 700 })
	await open(page, '/apps/dashboard/')
	const cut = page.locator('.panel[data-nxe-cut]')
	await expect(cut.first()).toBeVisible()
	expect(await cut.first().evaluate((e) => getComputedStyle(e).maskImage)).toContain('gradient')
	const field = page.locator('#nxe-capture-text')
	await field.fill('Buy milk')
	expect(await field.evaluate((e) => [getComputedStyle(e).boxShadow, getComputedStyle(e).borderTopWidth])).toEqual(['none', '0px'])
	await expect(page.locator('.nxe-cap__go')).toBeVisible()
	await field.fill('')
	await expect(page.locator('.nxe-cap__go')).toHaveCount(0)
	await page.setViewportSize({ width: 1440, height: 2400 })
	await expect(cut).toHaveCount(0)
})

test('widget sizes can be changed, are saved and reset', async ({ userPage: page }) => {
	await open(page, '/apps/dashboard/')
	const panel = page.locator('.panel[data-nxe-id="nxenhancer-storage"]')
	await expect(panel).toHaveAttribute('data-nxe-size', 'h')
	await page.locator('.nxe-hero__more > button').click()
	await page.getByRole('menuitem', { name: 'Customize widgets' }).click()
	const dlg = page.getByRole('dialog', { name: 'Customize the start page' })
	await expect(dlg).toBeVisible()
	// flat (½) only for widgets that can be flat
	await expect(dlg.locator('li', { hasText: 'Today' }).locator('input[value="h"]')).toHaveCount(0)
	await dlg.locator('li', { hasText: 'Your storage' }).locator('input[value="l"]').check({ force: true })
	// nothing changes until it is applied
	await expect(panel).toHaveAttribute('data-nxe-size', 'h')
	await dlg.getByRole('button', { name: 'Apply' }).click()
	await expect(dlg).toBeHidden()
	await expect(panel).toHaveAttribute('data-nxe-size', 'l')
	await expect(panel).toHaveCSS('grid-column-end', 'span 6')
	await page.reload()
	await expect(panel).toHaveAttribute('data-nxe-size', 'l')
	await page.locator('.nxe-hero__more > button').click()
	await page.getByRole('menuitem', { name: 'Customize widgets' }).click()
	await dlg.getByRole('button', { name: 'Reset sizes' }).click()
	await dlg.getByRole('button', { name: 'Apply' }).click()
	await expect(panel).toHaveAttribute('data-nxe-size', 'h')
})

test('choices in widgets belong to the account: a new browser session finds them again', async ({ userPage: page, as }) => {
	await open(page, '/apps/dashboard/')
	const w = page.locator('[data-nxe-widget="nxenhancer-capture"]')
	await w.locator('.nxe-cap__sel button').first().click()
	await page.getByRole('menuitemradio', { name: 'Event' }).click()
	await expect(w.locator('input#nxe-capture-text')).toHaveAttribute('placeholder', /Dentist/)
	await page.waitForTimeout(800) // saving is merged for a moment
	// nothing of it stays in the browser
	expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('nxenhancer.') && k !== 'nxenhancer.off'))).toEqual([])
	// another session (other device, or after logging out and in again) has it from the server
	const { page: second } = await as('user')
	await open(second, '/apps/dashboard/')
	await expect(second.locator('[data-nxe-widget="nxenhancer-capture"] input#nxe-capture-text')).toHaveAttribute('placeholder', /Dentist/)
	await api(page, 'PUT', 'apps/nxenhancer/api/v1/user/config', { values: { capture_kind: '' } })
})

test('quick capture creates a task through CalDAV', async ({ userPage: page }) => {
	await open(page, '/apps/dashboard/')
	const w = page.locator('[data-nxe-widget="nxenhancer-capture"]')
	await w.locator('.nxe-cap__sel button').first().click()
	await page.getByRole('menuitemradio', { name: 'Task' }).click()
	const title = 'E2E Aufgabe ' + Date.now()
	await w.locator('input#nxe-capture-text').fill(title + ' morgen 9:00')
	await expect(w.locator('.nxe-cap__hint')).toContainText(/due/)
	await w.locator('input#nxe-capture-text').press('Enter')
	await expect(w.locator('.nxe-cap__hint')).toContainText(/Task saved/)
	// It shows up in the Tasks app's data (CalDAV), with the parsed due date
	const found = await page.evaluate(async (title) => {
		const uid = (window as unknown as { OC: { getCurrentUser: () => { uid: string } } }).OC.getCurrentUser().uid
		const r = await fetch(`/remote.php/dav/calendars/${encodeURIComponent(uid)}/`, { method: 'PROPFIND', headers: { Depth: '1', requesttoken: (window as unknown as { OC: { requestToken: string } }).OC.requestToken } })
		const hrefs = [...(await r.text()).matchAll(/<d:href>([^<]+)<\/d:href>/g)].map((m) => m[1]!)
		for (const h of hrefs) {
			const q = await fetch(h, { method: 'REPORT', headers: { Depth: '1', 'Content-Type': 'application/xml', requesttoken: (window as unknown as { OC: { requestToken: string } }).OC.requestToken }, body: '<c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><c:calendar-data/></d:prop><c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="VTODO"/></c:comp-filter></c:filter></c:calendar-query>' })
			const t = await q.text()
			if (t.includes(title)) {
				return t.slice(t.indexOf(title) - 200, t.indexOf(title) + 200)
			}
		}
		return null
	}, title)
	expect(found).toContain('DUE')
	expect(found).not.toContain('morgen')
})

test('personal dashboard choices stay personal', async ({ userPage, adminPage }) => {
	await open(userPage, '/apps/dashboard/')
	await api(userPage, 'PUT', 'apps/nxenhancer/api/v1/user/config', { values: { dashboard_sizes: { 'nxenhancer-inbox': 'l' } } })
	await open(adminPage, '/apps/dashboard/')
	await expect(adminPage.locator('.panel[data-nxe-id="nxenhancer-inbox"]')).toHaveAttribute('data-nxe-size', 's')
	await api(userPage, 'PUT', 'apps/nxenhancer/api/v1/user/config', { values: { dashboard_sizes: {} } })
})

test('the Nextcloud dashboard itself runs without errors for normal accounts and administrators', async ({ as }) => {
	for (const role of ['user', 'admin'] as const) {
		const { page } = await as(role)
		const errors: string[] = []
		page.on('pageerror', (e) => errors.push(e.message + ' ' + (e.stack ?? '').split('\n').slice(0, 3).join(' ')))
		await open(page, '/apps/dashboard/')
		await page.waitForTimeout(3000)
		// errors of the dashboard or of our widgets; other apps (e.g. a music player's sidebar tab) are not ours
		expect(errors.filter((e) => /dashboard-main|nxenhancer/.test(e)), role).toEqual([])
	}
})

test('widgets of other apps and our own show new content after a refresh', async ({ userPage: page }) => {
	await open(page, '/apps/files/')
	const title = 'E2E refresh ' + Date.now()
	const dav = (method: string, body?: string) => page.evaluate(async ([method, body]) => {
		const w = window as unknown as { OC: { requestToken: string, getCurrentUser: () => { uid: string } } }
		const r = await fetch(`/remote.php/dav/calendars/${encodeURIComponent(w.OC.getCurrentUser().uid)}/personal/nxe-e2e-refresh.ics`, { method, body, headers: { requesttoken: w.OC.requestToken, 'Content-Type': 'text/calendar' } })
		return r.status
	}, [method, body] as const)
	try {
		await open(page, '/apps/dashboard/')
		const foreign = page.locator('.panel[data-nxe-id="calendar"]')
		const own = page.locator('.panel[data-nxe-id="nxenhancer-today"]')
		await expect(foreign.getByRole('button', { name: 'Refresh' })).toBeVisible()
		await expect(own.getByRole('button', { name: 'Refresh' })).toBeVisible()
		const at = (ms: number) => new Date(Date.now() + ms).toISOString().replace(/[-:]|\.\d+/g, '')
		expect(await dav('PUT', ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//e2e//EN', 'BEGIN:VEVENT', 'UID:nxe-e2e-refresh', `DTSTAMP:${at(0)}`, `DTSTART:${at(600_000)}`, `DTEND:${at(1_200_000)}`, 'SUMMARY:' + title, 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n'))).toBeLessThan(300)
		await expect(foreign).not.toContainText(title)
		await foreign.getByRole('button', { name: 'Refresh' }).click()
		await expect(foreign).toContainText(title)
		await own.getByRole('button', { name: 'Refresh' }).click()
		await expect(own).toContainText(title)
	} finally {
		await dav('DELETE')
	}
})

test('the Notes widget shows the latest notes', async ({ userPage: page }) => {
	await open(page, '/apps/dashboard/')
	const title = 'E2E note ' + Date.now()
	const id = await page.evaluate(async (title) => {
		const headers = { 'Content-Type': 'application/json', requesttoken: (window as unknown as { OC: { requestToken: string } }).OC.requestToken }
		return (await (await fetch('/index.php/apps/notes/api/v1/notes', { method: 'POST', headers, body: JSON.stringify({ title, content: title }) })).json()).id as number
	}, title)
	try {
		await page.reload()
		await expect(page.locator('[data-nxe-widget="nxenhancer-notes"]')).toContainText(title)
	} finally {
		await page.evaluate((id) => fetch('/index.php/apps/notes/api/v1/notes/' + id, { method: 'DELETE', headers: { requesttoken: (window as unknown as { OC: { requestToken: string } }).OC.requestToken } }), id)
	}
})
