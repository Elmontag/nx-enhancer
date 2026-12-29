/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * The app bar of phones and tablets: where it sits for each way the device is held, how many
 * apps it shows, the "More" sheet with Nextcloud's own menus, the install hint, the keyboard
 * and folding it away in apps that fill the frame. Also the manifest of the whole cloud.
 */

import type { Page } from '@playwright/test'

import AxeBuilder from '@axe-core/playwright'
import { expect, open, test } from './fixtures'

/** Where the bar is and what it shows. */
function look(page: Page) {
	return page.evaluate(() => {
		const rail = document.getElementById('nxe-rail')!.getBoundingClientRect()
		const header = document.getElementById('header')!
		const seen = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)].filter((e) => {
			const r = e.getBoundingClientRect()
			return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && e.offsetParent !== null
		})
		const apps = seen('#nxe-rail a.nxe-rail__item')
		const frame = document.querySelector('body > #content, body > #content-vue')!.getBoundingClientRect()
		return {
			rail: { x: Math.round(rail.x), y: Math.round(rail.y), w: Math.round(rail.width), h: Math.round(rail.height) },
			header: getComputedStyle(header).display !== 'none',
			apps: apps.length,
			narrowest: Math.min(...apps.map((a) => a.getBoundingClientRect().width)),
			labels: apps.every((a) => (a.querySelector('.nxe-rail__label') as HTMLElement | null)?.offsetParent !== null),
			more: seen('.nxe-rail__more').length === 1,
			all: seen('.nxe-rail__all').length === 1,
			// Nextcloud's own buttons: in the "More" sheet on phones and tablets
			own: seen('#header :is(#notifications .notifications-button > button, #contactsmenu > .header-menu__trigger, #user-menu > .header-menu__trigger)').length,
			frame: { x: Math.round(frame.x), y: Math.round(frame.y), w: Math.round(frame.width), h: Math.round(frame.height) },
		}
	})
}

const HELD = [
	{ name: 'phone upright', width: 390, height: 844, bar: 'bottom', apps: 4 },
	{ name: 'phone on its side', width: 844, height: 390, bar: 'side', apps: 4 },
	{ name: 'tablet upright', width: 820, height: 1180, bar: 'bottom', apps: 7 },
	{ name: 'tablet on its side', width: 1180, height: 820, bar: 'side', apps: 7 },
] as const

test.describe('touch screens', () => {
	test.use({ hasTouch: true })

	for (const d of HELD) {
		test(`${d.name}: bar at the ${d.bar}, apps that fit, "More", no header buttons`, async ({ as }) => {
			const { page } = await as('user')
			await page.setViewportSize({ width: d.width, height: d.height })
			await open(page, '/apps/files/')
			const m = await look(page)
			expect(m.more, '"More" is there').toBe(true)
			expect(m.all, 'no "all apps" button beside it').toBe(false)
			expect(m.own, 'bell, contacts and account are in the sheet').toBe(0)
			expect(m.labels, 'apps are named').toBe(true)
			expect(m.apps).toBe(d.apps)
			if (d.bar === 'bottom') {
				expect(m.rail.y + m.rail.h).toBeGreaterThan(d.height - 70)
				expect(m.narrowest, 'wide enough for a thumb').toBeGreaterThanOrEqual(72)
				expect(m.frame.y + m.frame.h, 'the frame ends above the bar').toBeLessThanOrEqual(m.rail.y)
			} else {
				expect(m.rail.x).toBeLessThan(8)
				expect(m.rail.h).toBeGreaterThan(d.height / 2)
				expect(m.frame.x, 'the frame starts beside the rail').toBeGreaterThanOrEqual(m.rail.x + m.rail.w)
			}
		})
	}

	test('the bar has its apps at their places from its first picture on', async ({ as }) => {
		const { page } = await as('user')
		await page.setViewportSize({ width: 390, height: 844 })
		await page.addInitScript(() => {
			const seen: string[] = []
			;(window as unknown as { nxeSeen: string[] }).nxeSeen = seen
			const note = () => {
				const places = [...document.querySelectorAll<HTMLElement>('.nxe-rail__item')].filter((e) => e.offsetWidth)
					.map((e) => { const r = e.getBoundingClientRect(); return `${Math.round(r.x)}+${Math.round(r.width)}${e.classList.contains('is-active') ? '*' : ''}` }).join(' ')
				if (places && places !== seen.at(-1)) {
					seen.push(places)
				}
				requestAnimationFrame(note)
			}
			requestAnimationFrame(note)
		})
		for (const path of ['/apps/files/', '/apps/dashboard/']) {
			await open(page, path)
			await expect(page.locator('#nxe-palette')).toBeAttached()
			await page.waitForTimeout(1500)
			expect(await page.evaluate(() => (window as unknown as { nxeSeen: string[] }).nxeSeen), path).toHaveLength(1)
		}
	})

	test('the editor of the calendar fits a small phone, also with guests', async ({ as }) => {
		const { page } = await as('user')
		await page.setViewportSize({ width: 360, height: 740 })
		await open(page, '/apps/files/')
		const dav = (method: string, body?: string) => page.evaluate(async ([m, b]) => {
			const w = window as unknown as { OC: { requestToken: string, getCurrentUser: () => { uid: string } } }
			const r = await fetch(`/remote.php/dav/calendars/${encodeURIComponent(w.OC.getCurrentUser().uid)}/personal/nxe-e2e-guests.ics`, { method: m!, body: b, headers: { requesttoken: w.OC.requestToken, 'Content-Type': 'text/calendar' } })
			return r.status
		}, [method, body] as const)
		// SCHEDULE-AGENT=NONE: nobody gets a mail
		expect(await dav('PUT', ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:nxe', 'BEGIN:VEVENT', 'UID:nxe-e2e-guests', 'DTSTAMP:20270101T000000Z', 'DTSTART:20270309T100000Z', 'DTEND:20270309T120000Z', 'SUMMARY:nxe guests', 'RRULE:FREQ=WEEKLY;COUNT=2', 'ORGANIZER;SCHEDULE-AGENT=NONE;CN=Host:mailto:host@example.org', 'ATTENDEE;SCHEDULE-AGENT=NONE;CN=A guest with quite a long name:mailto:a.guest.with.quite.a.long.name@example.org', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n'))).toBeLessThan(300)
		try {
			const response = await page.goto('/apps/calendar/timeGridDay/2027-03-09')
			test.skip(!response || response.status() >= 400, 'calendar is not installed')
			await page.locator('.fc-timegrid-event', { hasText: 'nxe guests' }).first().click()
			await expect(page.locator('.app-full .invitees-list-item').first()).toBeVisible()
			const m = await page.evaluate(() => {
				const box = document.querySelector<HTMLElement>('.app-full')!.closest<HTMLElement>('.modal-container__content')!
				return { over: box.scrollWidth - box.clientWidth, top: document.querySelector('.app-full')!.getBoundingClientRect().top }
			})
			expect(m.over, 'nothing to scroll sideways').toBeLessThanOrEqual(0)
			expect(m.top, 'no room for a header that is not there').toBeLessThan(20)
		} finally {
			await dav('DELETE')
		}
	})

	test('turning the device moves the bar without loading the page again', async ({ as }) => {
		const { page } = await as('user')
		await page.setViewportSize({ width: 820, height: 1180 })
		await open(page, '/apps/files/')
		await page.evaluate(() => { (window as unknown as { nxeSame: boolean }).nxeSame = true })
		expect((await look(page)).rail.y).toBeGreaterThan(1000)
		await page.setViewportSize({ width: 1180, height: 820 })
		await expect.poll(async () => (await look(page)).rail.x).toBeLessThan(8)
		await expect.poll(async () => (await look(page)).rail.h).toBeGreaterThan(400)
		await page.setViewportSize({ width: 820, height: 1180 })
		await expect.poll(async () => (await look(page)).rail.y).toBeGreaterThan(1000)
		expect(await page.evaluate(() => (window as unknown as { nxeSame?: boolean }).nxeSame)).toBe(true)
	})

	test('"More" lists all apps and opens Nextcloud\'s own menus; Escape gives the focus back', async ({ as }) => {
		const { page } = await as('user')
		await page.setViewportSize({ width: 390, height: 844 })
		await open(page, '/apps/files/')
		const more = page.locator('.nxe-rail__more')
		await more.click()
		const sheet = page.locator('#nxe-more')
		await expect(sheet).toBeVisible()
		await expect(more).toHaveAttribute('aria-expanded', 'true')
		const navApps = await page.evaluate(() => (window as unknown as { OC?: unknown }).OC !== undefined && document.querySelectorAll('#nxe-rail a.nxe-rail__item').length)
		expect(await sheet.locator('.nxe-sheet__app').count()).toBeGreaterThan(Number(navApps))
		// a sheet that covers the page: the box stays inside the screen
		const box = (await sheet.boundingBox())!
		expect(box.y + box.height).toBeLessThanOrEqual(845)
		expect(box.x).toBeGreaterThanOrEqual(0)
		const axe = await new AxeBuilder({ page }).include('#nxe-more').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
		expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])
		await page.keyboard.press('Escape')
		await expect(sheet).toHaveCount(0)
		await expect(more).toBeFocused()

		// the account: Nextcloud's menu opens in place of the sheet
		await more.click()
		await sheet.locator('.nxe-sheet__row', { hasText: /account/ }).click()
		await expect(sheet).toHaveCount(0)
		await expect(page.locator('#header-menu-user-menu')).toBeVisible()
		const menu = (await page.locator('#header-menu-user-menu').boundingBox())!
		expect(menu.y + menu.height, 'above the bar').toBeLessThanOrEqual(844 - 60)
		await page.keyboard.press('Escape')

		// the scrim closes as well
		await more.click()
		await page.mouse.click(195, 40)
		await expect(sheet).toHaveCount(0)
	})

	test('an app that is not in the bar opens from "More", and "More" then shows where you are', async ({ as }) => {
		test.setTimeout(120_000)
		const { page } = await as('user')
		await page.setViewportSize({ width: 390, height: 844 })
		await open(page, '/apps/files/')
		const inBar = await page.locator('#nxe-rail a.nxe-rail__item').evaluateAll((as) => as.map((a) => a.getAttribute('href')))
		await page.locator('.nxe-rail__more').click()
		const other = page.locator('#nxe-more .nxe-sheet__app').filter({ hasNot: page.locator('[aria-current]') })
		const hrefs = await other.evaluateAll((as) => as.map((a) => a.getAttribute('href')!))
		// a light app: the calendar takes long to load
		const target = ['activity', 'notes', 'tasks', 'deck', 'contacts', 'calendar'].map((id) => hrefs.find((h) => !inBar.includes(h) && h.endsWith(`/apps/${id}/`))).find(Boolean)
		test.skip(!target, 'every app is in the bar')
		await page.locator(`#nxe-more a[href="${target}"]`).click()
		await expect(page).toHaveURL(new RegExp(target!.replace('/index.php', '').replace(/\//g, '\\/')), { timeout: 30_000 })
		await page.locator('#nxe-rail').waitFor()
		await expect(page.locator('.nxe-rail__more')).toHaveClass(/is-active/)
	})

	test('install hint: the browser\'s dialog, closed for good on this device', async ({ as }) => {
		const { page } = await as('user')
		await page.setViewportSize({ width: 390, height: 844 })
		await open(page, '/apps/files/')
		// what Chromium sends once the cloud can be installed
		const offer = () => page.evaluate(() => {
			const e = new Event('beforeinstallprompt', { cancelable: true })
			const w = window as unknown as { nxePrompted: number }
			w.nxePrompted = 0
			Object.assign(e, { prompt: async () => { w.nxePrompted++ }, userChoice: Promise.resolve({ outcome: 'dismissed' }) })
			window.dispatchEvent(e)
			return e.defaultPrevented
		})
		expect(await offer(), 'the browser\'s own banner waits').toBe(true)
		await page.locator('.nxe-rail__more').click()
		const hint = page.locator('.nxe-sheet__install')
		await expect(hint).toBeVisible()
		await hint.getByRole('button', { name: 'Install' }).click()
		expect(await page.evaluate(() => (window as unknown as { nxePrompted: number }).nxePrompted)).toBe(1)
		await hint.getByRole('button', { name: 'Do not show again' }).click()
		await expect(hint).toHaveCount(0)
		expect(await page.evaluate(() => localStorage.getItem('nxenhancer.installHint'))).toBe('off')
		// next page, the browser offers again: the hint stays away, the browser keeps its banner
		await page.reload()
		await page.locator('#nxe-rail').waitFor()
		expect(await offer()).toBe(false)
		await page.locator('.nxe-rail__more').click()
		await expect(page.locator('#nxe-more')).toBeVisible()
		await expect(hint).toHaveCount(0)
		await page.evaluate(() => localStorage.removeItem('nxenhancer.installHint'))
	})

	test('the touch keyboard: the bar steps aside while a field has the focus', async ({ as }) => {
		const { page } = await as('user')
		await page.setViewportSize({ width: 390, height: 844 })
		await open(page, '/apps/files/')
		const before = await look(page)
		await page.evaluate(() => {
			const field = document.createElement('input')
			field.id = 'nxe-e2e-field'
			document.querySelector('body > #content, body > #content-vue')!.prepend(field)
		})
		await page.locator('#nxe-e2e-field').focus()
		await expect.poll(async () => (await look(page)).header).toBe(false)
		expect((await look(page)).frame.h, 'the page gets the room').toBeGreaterThan(before.frame.h + 50)
		// a checkbox brings no keyboard
		await page.evaluate(() => { document.getElementById('nxe-e2e-field')!.setAttribute('type', 'checkbox') })
		await page.locator('#nxe-e2e-field').blur()
		await page.locator('#nxe-e2e-field').focus()
		await expect.poll(async () => (await look(page)).header).toBe(true)
	})

	test('in an app that fills the frame the bar folds away, a grip brings it back', async ({ as }) => {
		const { page } = await as('user')
		await page.setViewportSize({ width: 390, height: 844 })
		await open(page, '/apps/files/')
		await page.locator('.nxe-rail__more').click()
		await expect(page.locator('#nxe-more')).toBeVisible()
		await expect(page.locator('#nxe-more').getByText('Hide the app bar'), 'only where something fills the frame').toHaveCount(0)
		await page.keyboard.press('Escape')
		// a main area pinned to the window, as editors do (features/frameFit.ts)
		await page.evaluate(async () => {
			const el = document.createElement('div')
			el.style.cssText = 'position: fixed; left: 0; top: 0; width: 100%; height: 100vh'
			document.querySelector('body > #content, body > #content-vue')!.appendChild(el)
			await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
		})
		await expect(page.locator('[data-nxe-fit]')).toHaveCount(1)
		const before = await look(page)
		await page.locator('.nxe-rail__more').click()
		await page.locator('#nxe-more').getByText('Hide the app bar').click()
		await expect.poll(async () => (await look(page)).header).toBe(false)
		const folded = await look(page)
		expect(folded.frame.y + folded.frame.h, 'the frame reaches the bottom').toBeGreaterThan(844 - 12)
		expect(folded.frame.h).toBeGreaterThan(before.frame.h + 50)
		const grip = page.getByRole('button', { name: 'Show the app bar' })
		const g = (await grip.boundingBox())!
		expect(Math.min(g.width, g.height), 'a target a finger can hit').toBeGreaterThanOrEqual(28)
		await grip.click()
		await expect.poll(async () => (await look(page)).header).toBe(true)
		expect((await look(page)).frame.h).toBe(before.frame.h)
		await expect(grip).toHaveCount(0)
	})
})

test.describe('with a mouse', () => {
	test('the desktop rail stays as it was: all apps, the palette, Nextcloud\'s buttons', async ({ as }) => {
		const { page } = await as('user')
		await page.setViewportSize({ width: 1280, height: 800 })
		await open(page, '/apps/files/')
		const m = await look(page)
		expect(m.all).toBe(true)
		expect(m.more).toBe(false)
		expect(m.own).toBe(3)
		expect(m.rail.x).toBeLessThan(8)
	})

	test('a narrow window gets the bar at the bottom, the keyboard rule stays off', async ({ as }) => {
		const { page } = await as('user')
		await page.setViewportSize({ width: 600, height: 800 })
		await open(page, '/apps/files/')
		const m = await look(page)
		expect(m.more).toBe(true)
		expect(m.rail.y + m.rail.h).toBeGreaterThan(730)
		await page.evaluate(() => {
			const field = document.createElement('input')
			field.id = 'nxe-e2e-field'
			document.querySelector('body > #content, body > #content-vue')!.prepend(field)
		})
		await page.locator('#nxe-e2e-field').focus()
		await page.waitForTimeout(200)
		expect((await look(page)).header, 'no touch keyboard, the bar stays').toBe(true)
	})
})

test('the page offers the whole cloud from the start, not its app alone', async ({ as }) => {
	const { page } = await as('user')
	// before the page is through with loading: whoever installs then must not get "Dashboard"
	await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
		(window as unknown as { nxeManifest?: string | null }).nxeManifest = document.querySelector('link[rel="manifest"]')?.getAttribute('href')
	}, { capture: true, once: true }))
	for (const path of ['/apps/dashboard/', '/apps/files/']) {
		await page.goto(path)
		await expect.poll(() => page.evaluate(() => (window as unknown as { nxeManifest?: string }).nxeManifest), path).toMatch(/\/apps\/nxenhancer\/manifest\.webmanifest$/)
	}
})

test('the manifest of the whole cloud: installable with a PNG icon, shortcuts of the pinned apps', async ({ as, instance }) => {
	const { page } = await as('user')
	await open(page, '/apps/files/')
	await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', /\/apps\/nxenhancer\/manifest\.webmanifest$/)
	const cdp = await page.context().newCDPSession(page)
	const got = await cdp.send('Page.getAppManifest') as { url: string, errors: { message: string }[], data?: string }
	expect(got.url).toContain('/apps/nxenhancer/manifest.webmanifest')
	expect(got.errors.map((e) => e.message)).toEqual([])
	const m = JSON.parse(got.data!) as { id: string, scope: string, start_url: string, display: string, icons: { src: string, type: string, sizes: string }[], shortcuts: { url: string }[] }
	expect(m.display).toBe('standalone')
	expect(m.scope.endsWith('/')).toBe(true)
	expect(m.shortcuts.length, 'the pinned apps').toBeGreaterThan(0)
	const pinned = await page.locator('#nxe-rail a.nxe-rail__item').evaluateAll((as) => as.map((a) => a.getAttribute('href')))
	const path = (u: string | null) => new URL(u ?? '', page.url()).pathname
	expect(m.shortcuts.map((s) => path(s.url))).toEqual(pinned.slice(0, m.shortcuts.length).map(path))
	// every icon is a real PNG of the size it claims, whatever theming has as favicon (nc34: SVG)
	for (const icon of m.icons) {
		const r = await page.request.get(icon.src)
		expect(r.status(), icon.src).toBe(200)
		expect(r.headers()['content-type']).toBe('image/png')
		const b = await r.body()
		expect(b.subarray(1, 4).toString()).toBe('PNG')
		expect(`${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`, `${instance} ${icon.src}`).toBe(icon.sizes)
	}
	const errors = await cdp.send('Page.getInstallabilityErrors') as { installabilityErrors: { errorId: string }[] }
	expect(errors.installabilityErrors.map((e) => e.errorId)).toEqual([])
})
