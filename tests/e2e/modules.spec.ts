/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * Announcements, shortcuts, quick actions, display presets and continuity.
 */

import type { Page } from '@playwright/test'

import { Buffer } from 'node:buffer'
import { startAudio } from './audio'
import { occ, setLayout, USERS } from './env'
import { api, expect, open, test } from './fixtures'

test.describe.configure({ mode: 'serial' })

const GROUP = 'nxe-e2e-family'
const ADMIN = 'apps/nxenhancer/api/v1/admin/config'
const USER = 'apps/nxenhancer/api/v1/user/config'

test.beforeAll(({ instance }) => {
	try {
		occ(instance, ['group:add', GROUP])
	} catch { /* exists */ }
	occ(instance, ['group:adduser', GROUP, USERS.user])
})
test.afterAll(({ instance }) => {
	occ(instance, ['group:delete', GROUP])
})

test('announcements reach their group, can be dismissed, critical ones stay', async ({ adminPage: admin, as }) => {
	await open(admin, '/apps/files/')
	const now = Math.floor(Date.now() / 1000)
	const set = await api(admin, 'PUT', ADMIN, { values: { announcements: [
		{ id: 'e2efamily1', title: 'Family dinner on Sunday', body: 'Bring dessert.', level: 'info', groups: [GROUP], link: '/apps/calendar/' },
		{ id: 'e2eadmins1', title: 'Only for admins', level: 'info', groups: ['admin'] },
		{ id: 'e2ecrit001', title: 'Maintenance tonight', level: 'critical', end: now + 3600 },
	] } })
	expect(set.status).toBe(200)
	try {
		const { page } = await as('user')
		await open(page, '/apps/files/')
		await api(page, 'PUT', USER, { values: { dismissed_announcements: [] } })
		await page.reload()
		await page.locator('#nxe-rail').waitFor()
		const banner = page.locator('#nxe-announcements .nxe-ann')
		await expect(banner).toBeVisible()
		await expect(page.getByText('Only for admins')).toHaveCount(0)
		await expect(banner).toContainText('1 of 2')
		await expect(banner).toContainText('Family dinner on Sunday')
		const saved = page.waitForResponse((r) => r.url().includes('/user/config') && r.request().method() === 'PUT')
		await banner.getByRole('button', { name: 'Dismiss' }).click()
		expect((await saved).status()).toBe(200)
		await expect(banner).toContainText('Maintenance tonight')
		await expect(banner.getByRole('button', { name: 'Dismiss' })).toHaveCount(0)
		await expect(banner).toHaveAttribute('role', 'alert')
		await page.reload()
		await page.locator('#nxe-rail').waitFor()
		await expect(page.locator('#nxe-announcements')).toContainText('Maintenance tonight')
		await expect(page.locator('#nxe-announcements')).not.toContainText('Family dinner')
		// the banner does not push other apps' content out of reach
		const box = await page.locator('#nxe-announcements').boundingBox()
		expect(box!.height).toBeLessThan(120)
		// normal accounts cannot publish announcements
		const forged = await api(page, 'PUT', ADMIN, { values: { announcements: [] } })
		expect(forged.status).toBe(403)
		expect((await api(page, 'PUT', USER, { values: { announcements: [] } })).status).toBe(400)
	} finally {
		await api(admin, 'PUT', ADMIN, { values: { announcements: [] } })
	}
})

test('a page becomes a shortcut from the palette and shows up in the rail', async ({ userPage: page }) => {
	await open(page, '/apps/files/')
	await api(page, 'PUT', USER, { values: { shortcuts: [], rail_shortcuts: true } })
	await open(page, '/apps/files/?dir=/')
	await page.keyboard.press('Control+k')
	await page.locator('#nxe-palette input').fill('shortcut')
	await page.getByRole('button', { name: 'Add a shortcut to this page' }).click()
	await expect(page.locator('#nxe-palette')).toContainText('Shortcut added')
	await page.keyboard.press('Escape')
	await page.reload()
	await page.locator('#nxe-rail').waitFor()
	const item = page.locator('.nxe-rail__shortcut')
	await expect(item).toHaveCount(1)
	expect(await item.getAttribute('href')).toContain('/apps/files/')
	// context menu removes it again
	await item.click({ button: 'right', force: true })
	await page.getByRole('menuitem', { name: 'Remove shortcut' }).click()
	await expect(item).toHaveCount(0)
	// pages outside this cloud cannot be stored as own shortcuts
	for (const url of ['https://evil.example/', '//evil.example/x', 'javascript:alert(1)']) {
		const r = await api(page, 'PUT', USER, { values: { shortcuts: [{ id: 'abcdefgh', title: 'x', url }] } })
		expect(r.status, url).toBe(400)
	}
})

test('shared shortcuts from the administration reach their group and are read-only', async ({ adminPage: admin, as }) => {
	await open(admin, '/apps/files/')
	await api(admin, 'PUT', ADMIN, { values: { shared_shortcuts: [
		{ id: 'e2ealbum01', title: 'Family album', url: '/apps/photos/', icon: 'image', groups: [GROUP] },
		{ id: 'e2eintra01', title: 'Intranet', url: 'https://intranet.example/', icon: 'briefcase', groups: ['admin'] },
	] } })
	try {
		const { page } = await as('user')
		await open(page, '/apps/files/')
		await expect(page.locator('.nxe-rail__shortcut[aria-label^="Family album"]')).toHaveCount(1)
		await expect(page.locator('.nxe-rail__shortcut[aria-label^="Intranet"]')).toHaveCount(0)
		await page.locator('.nxe-rail__shortcut').first().click({ button: 'right', force: true })
		await expect(page.locator('.nxe-menu')).toContainText('Shared with you')
		await expect(page.getByRole('menuitem', { name: 'Remove shortcut' })).toHaveCount(0)
	} finally {
		await api(admin, 'PUT', ADMIN, { values: { shared_shortcuts: [] } })
	}
})

test('quick actions: create a task from the palette', async ({ userPage: page }) => {
	await open(page, '/apps/files/')
	const state = await page.evaluate(() => (window as unknown as { OCP: { InitialState: { loadState: (a: string, k: string) => { enabledApps: Record<string, boolean> } } } }).OCP.InitialState.loadState('nxenhancer', 'shell').enabledApps)
	test.skip(!state.tasks && !state.calendar, 'no tasks or calendar app on this instance')
	await page.keyboard.press('Control+k')
	const title = 'E2E palette task ' + Date.now()
	await page.locator('#nxe-palette input').fill(title + ' tomorrow')
	const btn = page.getByRole('button', { name: new RegExp(state.tasks ? 'New task' : 'New event') })
	await btn.click()
	await expect(page.locator('.nxe-pal__result')).toContainText(state.tasks ? 'Task saved' : 'Event saved')
})

test('large interface and labels apply from the first paint', async ({ userPage: page }) => {
	await open(page, '/apps/files/')
	await api(page, 'PUT', USER, { values: { ui_density: 'large', rail_names: 'always' } })
	try {
		await open(page, '/apps/files/')
		const meta = await page.locator('meta[name="nxenhancer-shell"]').getAttribute('content')
		expect(meta).toContain('large')
		expect(meta).toContain('labels')
		const item = page.locator('.nxe-rail__item').first()
		expect((await item.boundingBox())!.height).toBeGreaterThanOrEqual(56)
		await expect(item.locator('.nxe-rail__label')).toBeVisible()
	} finally {
		await api(page, 'PUT', USER, { values: { ui_density: null, rail_names: null } })
	}
})

test('recently opened pages follow the person to another device, and only them', async ({ userPage: page, as }) => {
	await open(page, '/apps/files/')
	await api(page, 'DELETE', 'apps/nxenhancer/api/v1/user/recent')
	const add = await api(page, 'POST', 'apps/nxenhancer/api/v1/user/recent', { path: '/index.php/apps/files/?dir=/Documents', title: 'Documents', app: 'files', device: 'phone' })
	expect(add.status).toBe(200)
	for (const path of ['https://evil.example/', '//evil.example', 'javascript:alert(1)']) {
		expect((await api(page, 'POST', 'apps/nxenhancer/api/v1/user/recent', { path, title: 'x', app: 'files', device: 'phone' })).status, path).toBe(400)
	}
	await page.keyboard.press('Control+k')
	await expect(page.locator('#nxe-palette')).toContainText('Continue where you left off')
	await expect(page.locator('#nxe-palette')).toContainText('Documents')
	// another account never sees them
	const { page: admin } = await as('admin')
	await open(admin, '/apps/files/')
	const other = await api(admin, 'GET', 'apps/nxenhancer/api/v1/user/recent')
	expect(JSON.stringify(other.json)).not.toContain('Documents')
	await api(page, 'DELETE', 'apps/nxenhancer/api/v1/user/recent')
})

test('administration editors: announcement form and group defaults', async ({ adminPage: page }) => {
	await page.goto('/index.php/settings/admin/nxenhancer?forceLanguage=en#announcements')
	await page.getByRole('button', { name: 'New announcement' }).click()
	await page.locator('#nxe-ann-title').fill('Editor test')
	await page.locator('#nxe-ann-link').fill('javascript:alert(1)')
	await expect(page.getByRole('button', { name: 'Publish' })).toBeDisabled()
	await expect(page.locator('.nxe-recform .nxe-setting__error')).toBeVisible()
	await page.locator('#nxe-ann-link').fill('')
	await page.getByRole('button', { name: 'Publish' }).click()
	await expect(page.locator('.nxe-records__list')).toContainText('Editor test')
	await expect(page.locator('.nxe-save')).toContainText('Saved')
	await page.getByRole('button', { name: 'Delete Editor test' }).click()
	await expect(page.locator('.nxe-save')).toContainText('Saved')
	await expect(page.getByText('No announcements.')).toBeVisible()
})

test('modules scale with the installed apps: without Notes there is no Notes widget', async ({ instance, userPage: page }) => {
	occ(instance, ['app:disable', 'notes'])
	try {
		setLayout(instance, USERS.user, ['nxenhancer-today', 'nxenhancer-capture', 'nxenhancer-notes'])
		// running server processes learn about the change after a few seconds (Nextcloud's app config cache)
		await expect(async () => {
			await open(page, '/apps/dashboard/')
			await expect(page.locator('[data-nxe-widget="nxenhancer-today"]')).toBeVisible()
			await expect(page.locator('.panel[data-nxe-id="nxenhancer-notes"]')).toHaveCount(0, { timeout: 1000 })
		}).toPass({ timeout: 30_000 })
		// the dialog says what is missing
		await page.locator('.nxe-hero__more > button').click()
		await page.getByRole('menuitem', { name: 'Customize widgets' }).click()
		const off = page.locator('.nxe-cust__row.is-off[data-widget="nxenhancer-notes"]')
		await expect(off).toContainText('Not available, needs the app Notes')
		await expect(off.getByRole('button')).toHaveCount(0)
		await page.getByRole('button', { name: 'Cancel' }).click()
		// Capture no longer offers notes
		const w = page.locator('[data-nxe-widget="nxenhancer-capture"]')
		await w.locator('.nxe-cap__sel button').first().click()
		await expect(page.getByRole('menuitemradio', { name: 'Note' })).toHaveCount(0)
		await expect(page.getByRole('menuitemradio', { name: 'Task' })).toBeVisible()
	} finally {
		occ(instance, ['app:enable', 'notes'])
		setLayout(instance, USERS.user)
	}
})

test('customize: widgets are added, removed and sorted in one dialog; others of the layout stay', async ({ instance, userPage: page }) => {
	setLayout(instance, USERS.user, ['nxenhancer-today', 'nxenhancer-tasks', 'nxenhancer-storage', 'some-app-that-is-off'])
	try {
		await open(page, '/apps/dashboard/')
		const dlg = page.getByRole('dialog', { name: 'Customize the start page' })
		const on = dlg.locator('.nxe-cust__row--on')
		await page.locator('.nxe-hero__more > button').click()
		await page.getByRole('menuitem', { name: 'Customize widgets' }).click()
		await expect(on).toHaveCount(3)
		// the same name twice is told apart by the app
		await expect(dlg.locator('[data-widget="calendar"]')).toContainText('from Calendar')
		await dlg.getByRole('button', { name: 'Add Favorites' }).click()
		await dlg.getByRole('button', { name: 'Remove Today' }).click()
		await dlg.getByRole('button', { name: 'Move Your storage up' }).click()
		await expect(on.locator('b')).toHaveText(['Your storage', 'Tasks', 'Favorites'])
		// sorting with the mouse
		await on.nth(2).dragTo(on.nth(0))
		await expect(on.locator('b')).toHaveText(['Favorites', 'Your storage', 'Tasks'])
		const loaded = page.waitForEvent('load')
		await dlg.getByRole('button', { name: 'Apply' }).click()
		await loaded
		await expect(page.locator('#app-dashboard .panel')).toHaveCount(3)
		const stored = await api(page, 'GET', 'apps/dashboard/api/v3/layout')
		expect(stored.json?.ocs?.data?.layout).toEqual(['nxenhancer-favorites', 'nxenhancer-storage', 'nxenhancer-tasks', 'some-app-that-is-off'])
	} finally {
		setLayout(instance, USERS.user)
	}
})

/** What the banner covers: visible controls and text of the page whose box meets it, and where the page begins. */
function coveredByBanner(page: Page) {
	return page.evaluate(() => {
		const ann = document.querySelector('#nxe-announcements')!.getBoundingClientRect()
		const covered: string[] = []
		for (const e of document.querySelectorAll('body *')) {
			if (e.closest('#nxe-announcements')) {
				continue
			}
			const r = e.getBoundingClientRect()
			const cs = getComputedStyle(e)
			if (r.width < 4 || r.height < 4 || cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) {
				continue
			}
			const leaf = e.children.length === 0 || e.matches('button, a, input, h1, h2')
			if (leaf && r.bottom > ann.top + 1 && r.top < ann.bottom - 1 && r.right > ann.left + 1 && r.left < ann.right - 1) {
				covered.push(e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + '.' + [...e.classList].slice(0, 2).join('.'))
			}
		}
		const f = document.querySelector('body > #content, body > #content-vue')!.getBoundingClientRect()
		return { covered, bannerBottom: ann.bottom, frameTop: f.top, frameBottom: f.bottom, header: document.querySelector('#header')!.getBoundingClientRect().top }
	})
}

for (const rail of [true, false]) {
	test(`an announcement moves the page down instead of covering it (${rail ? 'rail' : 'Nextcloud header'}), dismissed it moves back`, async ({ adminPage: admin, as, instance }) => {
		test.setTimeout(180_000)
		// put back exactly what was there, also when the test times out and its pages are gone
		const get = (key: string) => occ(instance, ['config:app:get', 'nxenhancer', key]).trim()
		const before = { announcements: get('announcements') || '[]', rail: get('feature_rail') || 'true' }
		await open(admin, '/apps/files/')
		await api(admin, 'PUT', ADMIN, { values: { feature_rail: rail, announcements: [
			{ id: 'e2elayout1', title: 'Coffee machine fixed', body: 'The one on the second floor works again, thanks to everybody who reported it.', level: 'info' },
			{ id: 'e2elayout2', title: 'Maintenance tonight', body: 'The cloud will be unavailable from 22:00 to 23:00 for an update of the database server.', level: 'critical', end: Math.floor(Date.now() / 1000) + 3600 },
		] } })
		try {
			const { page } = await as('user')
			// without the rail open() would wait for it in vain
			await page.goto('/index.php/apps/files/')
			await page.waitForLoadState('domcontentloaded')
			await api(page, 'PUT', USER, { values: { dismissed_announcements: [] } })
			for (const size of [{ width: 1440, height: 900 }, { width: 400, height: 840 }]) {
				await page.setViewportSize(size)
				// the dashboard as well: its frame has no margin of its own at the top
				for (const app of ['files', 'dashboard']) {
					await page.goto(`/index.php/apps/${app}/`)
					await page.locator('#nxe-announcements .nxe-ann').waitFor()
					await page.waitForTimeout(1500)
					const m = await coveredByBanner(page)
					expect(m.covered, `${app} ${size.width}px`).toEqual([])
					expect(m.frameTop, `${app} ${size.width}px: page starts below the banner`).toBeGreaterThanOrEqual(m.bannerBottom)
					expect(m.frameBottom, `${app} ${size.width}px: and still ends inside the window`).toBeLessThanOrEqual(size.height)
					if (!rail) {
						expect(m.header).toBeGreaterThanOrEqual(m.bannerBottom)
					}
				}
			}
			// the plain announcement can be dismissed, the critical one stays and keeps its band
			await page.setViewportSize({ width: 1440, height: 900 })
			await page.goto('/index.php/apps/files/')
			const banner = page.locator('#nxe-announcements .nxe-ann')
			await expect(banner).toContainText('Coffee machine fixed')
			await banner.getByRole('button', { name: 'Dismiss' }).click()
			await expect(banner).toContainText('Maintenance tonight')
			expect((await coveredByBanner(page)).covered).toEqual([])
			// only a plain one: dismissed, the page moves back at once, without reloading
			await api(admin, 'PUT', ADMIN, { values: { announcements: [
				{ id: 'e2elayout3', title: 'Coffee machine fixed again', level: 'info' },
			] } })
			await page.goto('/index.php/apps/files/')
			await expect(banner).toContainText('Coffee machine fixed again')
			const frameTop = () => page.evaluate(() => document.querySelector('body > #content, body > #content-vue')!.getBoundingClientRect().top)
			expect(await frameTop()).toBeGreaterThan(40)
			await banner.getByRole('button', { name: 'Dismiss' }).click()
			await expect(banner).toHaveCount(0)
			await expect.poll(frameTop).toBeLessThan(rail ? 20 : 60)
		} finally {
			const rail = !(before.rail === '0' || before.rail === 'false')
			// through the API, which reaches pages at once; occ only when the pages are gone (timeout)
			const r = await api(admin, 'PUT', ADMIN, { values: { feature_rail: rail, announcements: JSON.parse(before.announcements) } }).catch(() => null)
			if (r?.status !== 200) {
				occ(instance, ['config:app:set', 'nxenhancer', 'announcements', '--value=' + before.announcements, '--type=array'])
				occ(instance, ['config:app:set', 'nxenhancer', 'feature_rail', '--value=' + rail, '--type=boolean'])
			}
		}
		// without announcements the page is back in its place
		if (before.announcements === '[]') {
			const { page } = await as('user')
			await open(page, '/apps/files/')
			const top = await page.evaluate(() => document.querySelector('body > #content, body > #content-vue')!.getBoundingClientRect().top)
			expect(top).toBeLessThan(20)
			await expect(page.locator('#header')).toHaveCSS('top', '0px')
		}
	})
}

test('a shared shortcut has a picture of its own, only its audience gets it, and it is deleted with it', async ({ adminPage: admin, as }) => {
	const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="#e30613"/></svg>'
	const own = async () => ((await api(admin, 'GET', ADMIN)).json?.ocs?.data?.values as { shared_shortcuts: Array<{ image?: string }> }).shared_shortcuts
	await admin.goto('/index.php/settings/admin/nxenhancer#shortcuts')
	await api(admin, 'PUT', ADMIN, { values: { shared_shortcuts: [] } })
	await admin.reload()
	try {
		await admin.getByRole('button', { name: 'New shortcut' }).click()
		await admin.getByLabel('Name', { exact: true }).fill('Club')
		await admin.getByLabel('Address', { exact: true }).fill('/apps/files/?dir=/Club')
		// a script in the file is refused with a reason
		const file = admin.getByLabel('Picture file')
		await file.setInputFiles({ name: 'x.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(svg.replace('</svg>', '<script>alert(1)</script></svg>')) })
		const form = admin.locator('.nxe-recform')
		await form.getByRole('button', { name: 'Save' }).click()
		await expect(form.getByRole('alert')).toContainText('<script>')
		await file.setInputFiles({ name: 'x.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(svg) })
		await form.getByRole('button', { name: 'Save' }).click()
		await expect(form).toBeHidden()
		await expect.poll(async () => (await own())[0]?.image ?? '').toMatch(/^[a-f0-9]{32}$/)
		const id = (await own())[0]!.image!

		const { page } = await as('user')
		await open(page, '/apps/files/')
		const img = page.locator('.nxe-rail__shortcut img')
		await expect(img).toBeVisible()
		expect(await img.evaluate((e: HTMLImageElement) => e.naturalWidth)).toBeGreaterThan(0)
		const url = `/index.php/apps/nxenhancer/shortcut-icon/${id}`
		const res = await page.request.get(url)
		expect(res.headers()['content-security-policy']).toContain("default-src 'none'")
		expect(res.headers()['x-content-type-options']).toBe('nosniff')
		// normal accounts neither upload nor use the administration's preview
		expect((await page.request.get(`/index.php/apps/nxenhancer/admin/shortcut-icon/${id}`)).status()).toBe(403)
		expect(await page.evaluate(async () => {
			const d = new FormData()
			d.append('icon', new Blob(['<svg xmlns="http://www.w3.org/2000/svg"/>']), 'x.svg')
			return (await fetch('/index.php/apps/nxenhancer/admin/shortcut-icon', { method: 'POST', body: d, headers: { requesttoken: (window as unknown as { OC: { requestToken: string } }).OC.requestToken } })).status
		})).toBe(403)
		// shared with a group this person is not in: gone for them
		const list = await own()
		await api(admin, 'PUT', ADMIN, { values: { shared_shortcuts: [{ ...list[0], groups: ['admin'] }] } })
		expect((await page.request.get(url)).status()).toBe(404)

		// deleting the shortcut deletes the file
		await admin.reload()
		await admin.getByRole('button', { name: 'Delete Club' }).click()
		await expect.poll(async () => (await own()).length).toBe(0)
		expect((await admin.request.get(`/index.php/apps/nxenhancer/admin/shortcut-icon/${id}`)).status()).toBe(404)
	} finally {
		await api(admin, 'PUT', ADMIN, { values: { shared_shortcuts: [] } })
	}
})

test('a design changed while music plays reaches the playing page as well', async ({ instance, userPage: page }) => {
	const themes = () => page.evaluate(() => document.body.getAttribute('data-themes') ?? '')
	try {
		await open(page, '/apps/files/')
		await startAudio(page)
		expect(await themes()).not.toContain('dark')
		await page.locator('#nxe-rail [data-focus="app:dashboard"]').click({ force: true })
		const frame = page.frameLocator('#nxe-stage')
		await expect(frame.locator('#nxe-rail')).toBeVisible({ timeout: 30_000 })

		// another theme, as on the personal design page: the stage page shows it after the next page
		occ(instance, ['user:setting', USERS.user, 'theming', 'enabled-themes', '["dark"]'])
		await page.frames().find((f) => f.name().startsWith('nxe-stage'))!.goto('/index.php/settings/user/theming')
		await expect(frame.locator('body[data-themes*="dark"]')).toHaveCount(1, { timeout: 30_000 })

		// back to the playing app: same playback, new look
		await frame.locator('#nxe-rail [data-focus="app:files"]').click({ force: true })
		await expect(page.locator('#nxe-stage')).toHaveCount(0)
		expect(await page.evaluate(() => (document.getElementById('nxe-test-audio') as HTMLAudioElement).paused)).toBe(false)
		expect(await themes()).toContain('dark')
		await expect.poll(() => page.evaluate(() => [...document.querySelectorAll<HTMLLinkElement>('link.theme')].some((l) => l.href.includes('/theme/dark.css') && !l.media))).toBe(true)
	} finally {
		occ(instance, ['user:setting', '--delete', USERS.user, 'theming', 'enabled-themes'])
	}
})

test('today fills a stretched card with time and place, then "Coming next" and "Tomorrow"; alone it stays low; back-to-back events share a lane', async ({ instance, userPage: page }) => {
	test.setTimeout(150_000)
	await open(page, '/apps/files/')
	const stamp = Date.now()
	// the page lives at 8 o'clock of the next day (07:00 UTC), whenever the test runs: "Coming next" needs time left of the day
	const now = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate() + 1, 7))
	await page.clock.setFixedTime(now)
	const utc = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')
	const later = (min: number) => new Date(now.getTime() + min * 60_000)
	const tomorrow = (h: number) => new Date(now.getTime() + (24 + h - 8) * 3_600_000)
	const ics = (uid: string, from: Date, to: Date, title: string) => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//e2e//EN', 'BEGIN:VEVENT', 'UID:' + uid, 'DTSTAMP:20260101T000000Z', 'DTSTART:' + utc(from), 'DTEND:' + utc(to), 'SUMMARY:' + title, 'LOCATION:Raum 2', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n')
	const dav = (method: string, file: string, body?: string) => page.evaluate(async ([method, file, body]) => {
		const w = window as unknown as { OC: { requestToken: string, getCurrentUser: () => { uid: string } } }
		const r = await fetch(`/remote.php/dav/calendars/${encodeURIComponent(w.OC.getCurrentUser().uid)}/personal/${file}`, { method, body, headers: { requesttoken: w.OC.requestToken, 'Content-Type': 'text/calendar' } })
		return r.status
	}, [method, file, body] as const)
	const events: Array<[string, Date, Date, string]> = [
		['a', later(60), later(90), `Next A ${stamp}`],
		['b', later(90), later(120), `Next B ${stamp}`],
		['c', tomorrow(10), tomorrow(11), `Tomorrow C ${stamp}`],
		// the upcoming widget lists these, which makes its card the taller one
		...[2, 3, 4, 5, 6].map((d) => { const f = new Date(tomorrow(9).getTime() + (d - 1) * 86_400_000); const t = new Date(f.getTime() + 3_600_000); return [`u${d}`, f, t, `Later ${d} ${stamp}`] as [string, Date, Date, string] }),
	]
	const USER_CONFIG = 'apps/nxenhancer/api/v1/user/config'
	try {
		for (const [id, from, to, title] of events) {
			expect(await dav('PUT', `nxe-e2e-fill-${id}.ics`, ics(`nxe-e2e-fill-${id}-${stamp}`, from, to, title))).toBeLessThan(300)
		}
		await api(page, 'PUT', USER_CONFIG, { values: { dashboard_sizes: { 'nxenhancer-today': 'm', 'nxenhancer-upcoming': 's' } } })
		setLayout(instance, USERS.user, ['nxenhancer-today', 'nxenhancer-upcoming'])
		await page.setViewportSize({ width: 1440, height: 900 })
		await open(page, '/apps/dashboard/')
		const today = page.locator('.panel[data-nxe-id="nxenhancer-today"]')
		const upcoming = page.locator('.panel[data-nxe-id="nxenhancer-upcoming"]')
		await expect(upcoming).toContainText(`Later 4 ${stamp}`)
		await expect(today.locator('.nxe-rb__ev', { hasText: `Next B ${stamp}` })).toBeVisible()

		// one row: both cards as high as the taller one
		const box = async (l: typeof today) => (await l.boundingBox())!
		await expect.poll(async () => Math.abs((await box(today)).height - (await box(upcoming)).height)).toBeLessThan(2)
		// time and place in the events, the next events below the bar
		await expect(today.locator('.nxe-rb__ev.is-tall').first()).toContainText('Raum 2')
		const lists = today.locator('.nxe-today__list')
		await expect(lists.first().locator('h3')).toHaveText('Coming next')
		await expect(lists.first()).toContainText(`Next A ${stamp}`)
		// no stretch of empty card any more: less than one more row would fit below the content
		const unused = await today.evaluate((panel) => {
			const stage = panel.querySelector('.nxe-today')!
			const last = [...stage.children].at(-1)!.getBoundingClientRect().bottom
			return stage.getBoundingClientRect().bottom - last
		})
		expect(unused).toBeLessThan(12 + 22 + 40)

		// alone in its row the card is as low as its bar: nothing holds it up
		setLayout(instance, USERS.user, ['nxenhancer-today'])
		await open(page, '/apps/dashboard/')
		await expect(today.locator('.nxe-rb__ev', { hasText: `Next A ${stamp}` })).toBeVisible()
		await expect(today.locator('.nxe-today__list')).toHaveCount(0)
		// (the row keeps a place free until everything is loaded, dashboard/heights.ts)
		await expect.poll(() => today.evaluate((panel) => Math.abs(panel.querySelector('.nxe-today')!.getBoundingClientRect().height - panel.querySelector('.nxe-rb')!.getBoundingClientRect().height)), { timeout: 15_000 }).toBeLessThan(2)
		await expect(today.locator('.nxe-today__list')).toHaveCount(0)

		// back to back: one lane, two boxes side by side
		const [a, b] = await Promise.all([`Next A ${stamp}`, `Next B ${stamp}`].map(async (title) => (await today.locator('.nxe-rb__ev', { hasText: title }).boundingBox())!))
		expect(Math.abs(a!.y - b!.y)).toBeLessThan(1)
		expect(a!.x + a!.width).toBeLessThanOrEqual(b!.x)
	} finally {
		for (const [id] of events) {
			await dav('DELETE', `nxe-e2e-fill-${id}.ics`)
		}
		await api(page, 'PUT', USER_CONFIG, { values: { dashboard_sizes: null } })
		setLayout(instance, USERS.user)
	}
})

test('unread notifications: a number on "More" and on the icon of the installed app', async ({ as, instance }) => {
	const SUBJECT = 'nxe-e2e-badge'
	const { page } = await as('user')
	// the installed app's badge (navigator.setAppBadge) is recorded instead of shown
	await page.addInitScript(() => {
		const w = window as unknown as { nxeBadge: (number | null)[] }
		w.nxeBadge = []
		Object.assign(navigator, {
			setAppBadge: async (n: number) => { w.nxeBadge.push(n) },
			clearAppBadge: async () => { w.nxeBadge.push(null) },
		})
	})
	// a narrow window: the bar at the bottom with "More", also with a mouse
	await page.setViewportSize({ width: 600, height: 800 })
	const clean = async () => {
		const list = await api(page, 'GET', 'apps/notifications/api/v2/notifications')
		for (const n of ((list.json?.ocs?.data ?? []) as unknown as { notification_id: number, subject: string }[]).filter((x) => x.subject === SUBJECT)) {
			await api(page, 'DELETE', `apps/notifications/api/v2/notifications/${n.notification_id}`)
		}
	}
	occ(instance, ['notification:generate', USERS.user, SUBJECT])
	try {
		await open(page, '/apps/files/')
		const all = await api(page, 'GET', 'apps/notifications/api/v2/notifications')
		const n = ((all.json?.ocs?.data ?? []) as unknown as unknown[]).length
		expect(n).toBeGreaterThan(0)
		const more = page.locator('.nxe-rail__more')
		await expect(more.locator('.nxe-badge')).toHaveText(String(Math.min(n, 99)))
		await expect(more).toHaveAttribute('aria-label', new RegExp(`${n}`))
		await expect.poll(() => page.evaluate(() => (window as unknown as { nxeBadge: (number | null)[] }).nxeBadge.at(-1))).toBe(n)
		// the sheet shows the number beside Nextcloud's notifications
		await more.click()
		await expect(page.locator('#nxe-more .nxe-sheet__row', { hasText: 'Notifications' }).locator('.nxe-sheet__n')).toHaveText(String(Math.min(n, 99)))
		await page.keyboard.press('Escape')
		// all read: no number, the badge of the app goes
		await clean()
		const rest = ((await api(page, 'GET', 'apps/notifications/api/v2/notifications')).json?.ocs?.data ?? []) as unknown as unknown[]
		test.skip(rest.length > 0, 'the account has notifications of its own')
		await more.click()
		await expect(more.locator('.nxe-badge')).toHaveCount(0)
		await expect.poll(() => page.evaluate(() => (window as unknown as { nxeBadge: (number | null)[] }).nxeBadge.at(-1))).toBe(null)
	} finally {
		await clean()
	}
})
