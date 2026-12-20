/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * Apps in the content frame (issue #5): areas an app pins to the window fill the frame
 * instead of lying under the rail; what has to cover the window (viewer, dialogs, the
 * stage) still does; the rail stays on top and usable. Office apps only where installed.
 */

import type { Page } from '@playwright/test'
import type { Instance } from './env'

import { occ } from './env'
import { expect, open, test } from './fixtures'
import { collect, inside, underRail } from './overlap'

const DEVICES = [
	{ name: 'desktop', width: 1440, height: 900 },
	{ name: 'phone', width: 400, height: 840 },
]
// everyday apps, among them Music (AngularJS) with fixed navigation and sidebar inside the frame
const APPS = ['dashboard', 'files', 'calendar', 'contacts', 'tasks', 'notes', 'deck', 'spreed', 'photos', 'music', 'forms']

const enabled = new Map<Instance, Set<string>>()
function hasApp(instance: Instance, app: string): boolean {
	if (!enabled.has(instance)) {
		const list = JSON.parse(occ(instance, ['app:list', '--enabled', '--output=json'])) as { enabled: Record<string, string> }
		enabled.set(instance, new Set(Object.keys(list.enabled)))
	}
	return enabled.get(instance)!.has(app)
}

function frameRect(page: Page) {
	return page.evaluate(() => {
		const r = document.querySelector('body > #content, body > #content-vue')!.getBoundingClientRect()
		return { x: r.x, y: r.y, w: r.width, h: r.height }
	})
}

/** Puts an element pinned to the window (inset 0) into the frame or on body and measures it. */
function pinned(page: Page, where: 'frame' | 'body', z = 1) {
	return page.evaluate(({ where, z }) => {
		const el = document.createElement('div')
		el.id = 'nxe-test-pinned'
		el.style.cssText = `position: fixed; inset: 0; z-index: ${z}; background: rgba(255, 0, 0, .2)`
		const host = where === 'body' ? document.body : document.querySelector('body > #content, body > #content-vue')!
		host.appendChild(el)
		const r = el.getBoundingClientRect()
		return { x: r.x, y: r.y, w: r.width, h: r.height }
	}, { where, z })
}

/** Whether every rail entry is on top at its middle (nothing covers it). */
function railOnTop(page: Page) {
	return page.evaluate(() => [...document.querySelectorAll<HTMLElement>('#nxe-rail .nxe-rail__item, #nxe-rail .nxe-rail__all')]
		.filter((x) => x.offsetParent !== null && x.getBoundingClientRect().width > 0)
		.every((x) => {
			const r = x.getBoundingClientRect()
			if (r.bottom <= 0 || r.top >= innerHeight) {
				return true
			}
			const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
			return !!hit && (hit === x || x.contains(hit))
		}))
}

/** WebDAV with the page's session: creates or deletes a file of the test account, returns its id. */
function dav(page: Page, method: 'PUT' | 'DELETE', name: string) {
	return page.evaluate(async ({ method, name }) => {
		const oc = (window as unknown as { OC: { requestToken: string, getCurrentUser: () => { uid: string } } }).OC
		const url = `/remote.php/dav/files/${encodeURIComponent(oc.getCurrentUser().uid)}/${encodeURIComponent(name)}`
		const headers = { requesttoken: oc.requestToken }
		await fetch(url, { method, headers, body: method === 'PUT' ? '' : undefined, credentials: 'include' })
		if (method === 'DELETE') {
			return null
		}
		const r = await fetch(url, { method: 'PROPFIND', headers: { ...headers, Depth: '0', 'Content-Type': 'application/xml' }, credentials: 'include', body: '<?xml version="1.0"?><d:propfind xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns"><d:prop><oc:fileid/></d:prop></d:propfind>' })
		return (await r.text()).match(/<oc:fileid>(\d+)</)?.[1] ?? null
	}, { method, name })
}

for (const d of DEVICES) {
	test.describe(`frame ${d.name}`, () => {
		test.use({ viewport: { width: d.width, height: d.height } })
		// as() opens its context at 1440×900
		const user = async (as: (role: 'user') => Promise<{ page: Page }>) => {
			const { page } = await as('user')
			await page.setViewportSize({ width: d.width, height: d.height })
			return page
		}

		test('an area pinned to the window inside the frame fills the frame, not the window', async ({ as }) => {
			const page = await user(as)
			await open(page, '/apps/files/')
			const frame = await frameRect(page)
			const box = await pinned(page, 'frame')
			expect(Math.abs(box.x - frame.x), 'left edge').toBeLessThanOrEqual(1)
			expect(Math.abs(box.y - frame.y), 'top edge').toBeLessThanOrEqual(1)
			expect(Math.abs(box.w - frame.w), 'width').toBeLessThanOrEqual(1)
			expect(Math.abs(box.h - frame.h), 'height').toBeLessThanOrEqual(1)
			expect(await underRail(page)).toEqual([])
		})

		test('the rail stays on top of the frame, whatever z-index an app uses inside it', async ({ as }) => {
			const page = await user(as)
			await open(page, '/apps/files/')
			await pinned(page, 'frame', 2147483647)
			expect(await railOnTop(page)).toBe(true)
			// and keeps working: the palette opens from it (force: the name pill lies over the icon, see shell.spec.ts)
			await page.locator('.nxe-rail__all').click({ force: true })
			await expect(page.locator('dialog#nxe-palette')).toBeVisible()
		})

		test('an overlay on body still covers the whole window', async ({ as }) => {
			const page = await user(as)
			await open(page, '/apps/files/')
			const box = await pinned(page, 'body', 9998)
			expect(box).toEqual({ x: 0, y: 0, w: d.width, h: d.height })
			// over the rail, on purpose (like the viewer): not reported as covered by the rail
			expect(await underRail(page)).toEqual([])
		})

		for (const app of APPS) {
			test(`${app}: nothing of the app lies under the rail`, async ({ as, instance }) => {
				test.skip(!hasApp(instance, app), `${app} is not installed`)
				// Deck 1.19 does not load on Nextcloud 36 yet (see devices.spec.ts)
				test.skip(instance === 'nc36' && app === 'deck', 'Deck does not load on Nextcloud 36 yet')
				const page = await user(as)
				// without /index.php: the router of Contacts stays empty with it
				await page.goto(`/apps/${app}/`)
				await page.locator('#nxe-rail').waitFor({ timeout: 20_000 })
				await page.waitForTimeout(2000)
				expect(await underRail(page)).toEqual([])
				const scene = await page.evaluate(collect)
				// large areas the app pins inside the frame stay inside it (closed drawers slide out
				// to the left and are out of sight, those are not "large" on screen)
				const out = scene.boxes.filter((b) => b.inFrame && b.x >= 0 && (b.w >= scene.vw / 2 || b.h >= scene.vh / 2) && !inside(b, scene.frame))
				expect(out.map((b) => b.el)).toEqual([])
				expect(await railOnTop(page)).toBe(true)
			})
		}
	})
}

test.describe('office apps in the frame', () => {
	test.describe.configure({ timeout: 180_000 })

	test('ONLYOFFICE: the editor fills the frame, its side panel is free (issue #5)', async ({ as, instance }) => {
		test.skip(!hasApp(instance, 'onlyoffice'), 'ONLYOFFICE is not installed')
		const { page } = await as('user')
		await open(page, '/apps/files/')
		const name = `nxe-e2e-frame-${Date.now()}.docx`
		const made = await page.evaluate(async (name) => {
			const r = await fetch('/apps/onlyoffice/ajax/new', {
				method: 'POST',
				headers: { requesttoken: (window as unknown as { OC: { requestToken: string } }).OC.requestToken, 'Content-Type': 'application/x-www-form-urlencoded' },
				body: new URLSearchParams({ name, dir: '/' }),
				credentials: 'include',
			})
			return r.json() as Promise<{ id?: number, error?: string }>
		}, name)
		test.skip(!made.id, 'ONLYOFFICE cannot create documents here: ' + made.error)
		try {
			await page.goto(`/apps/onlyoffice/${made.id}`)
			await page.locator('#nxe-rail').waitFor({ timeout: 20_000 })
			const editor = page.locator('#app > iframe')
			await editor.waitFor({ timeout: 60_000 })
			const frame = await frameRect(page)
			await expect.poll(async () => {
				const b = (await editor.boundingBox())!
				return { left: Math.round(b.x - frame.x), right: Math.round(b.x + b.width - frame.x - frame.w) }
			}, { message: 'editor between the edges of the frame' }).toEqual({ left: 0, right: 0 })
			expect(await underRail(page)).toEqual([])
			expect(await railOnTop(page)).toBe(true)
			// the editor's left side panel (search, comments, navigation) is reachable
			const free = await page.evaluate(({ x, y }) => document.elementFromPoint(x + 20, y + 200)?.matches('#app > iframe'), frame)
			expect(free).toBe(true)
		} finally {
			await dav(page, 'DELETE', name)
		}
	})

	test('Element: the client stays in the frame', async ({ as, instance }) => {
		test.skip(!hasApp(instance, 'riotchat'), 'Element is not installed')
		const { page } = await as('user')
		await open(page, '/apps/riotchat/')
		const client = page.locator('#content iframe, #content-vue iframe').first()
		await client.waitFor({ timeout: 30_000 })
		const b = (await client.boundingBox())!
		expect(inside({ x: b.x, y: b.y, w: b.width, h: b.height }, await frameRect(page))).toBe(true)
		expect(await underRail(page)).toEqual([])
		expect(await railOnTop(page)).toBe(true)
	})

	test('Collabora: the document opens over the whole window, as Nextcloud intends', async ({ as, instance }) => {
		test.skip(!hasApp(instance, 'richdocuments'), 'Nextcloud Office is not installed')
		let wopi = ''
		try {
			wopi = occ(instance, ['config:app:get', 'richdocuments', 'wopi_url']).trim()
		} catch {
			// not configured
		}
		test.skip(!wopi, 'Nextcloud Office has no Collabora server configured')
		const { page } = await as('user')
		await open(page, '/apps/files/')
		const name = `nxe-e2e-frame-${Date.now()}.odt`
		const id = await dav(page, 'PUT', name)
		expect(id).toBeTruthy()
		try {
			await page.goto(`/apps/files/files/${id}?dir=/&openfile=true`)
			// the built-in CODE server may need a while for its first start
			await page.locator('#viewer iframe[id^="collaboraframe"]').waitFor({ timeout: 120_000 })
			const viewer = (await page.locator('#viewer').boundingBox())!
			const vp = page.viewportSize()!
			expect({ x: viewer.x, y: viewer.y, w: viewer.width, h: viewer.height }).toEqual({ x: 0, y: 0, w: vp.width, h: vp.height })
			expect(await underRail(page)).toEqual([])
		} finally {
			await dav(page, 'DELETE', name)
		}
	})
})
