/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * Apps in the content frame (issue #5): areas an app pins to the window fill the frame
 * instead of lying under the rail; what has to cover the window (viewer, dialogs, the
 * stage) still does; the rail stays on top and usable. Areas an app sizes from the window
 * (100vh minus its own header height) are fitted to the frame, top and bottom, by one rule
 * for every app (features/frameFit.ts). Office apps only where installed.
 */

import type { Page } from '@playwright/test'
import type { Instance } from './env'

import { request } from '@playwright/test'
import { INSTANCES, occ, password, USERS } from './env'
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

/** Designs may let the frame reach to the edges of the window: an area as high as the window fits there as it is. */
async function hasGap(page: Page) {
	return (await frameRect(page)).h < page.viewportSize()!.height - 1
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

/** Puts an element pinned with the given CSS into the frame and measures it once the shell had a frame to react. */
function sized(page: Page, css: string) {
	return page.evaluate(async (css) => {
		const el = document.createElement('div')
		el.className = 'nxe-test-sized'
		el.style.cssText = css
		document.querySelector('body > #content, body > #content-vue')!.appendChild(el)
		await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
		const r = el.getBoundingClientRect()
		return { x: r.x, y: r.y, w: r.width, h: r.height, fitted: el.hasAttribute('data-nxe-fit') }
	}, css)
}

/** Edges of b relative to the frame's (0 everywhere: b fills the frame exactly). */
function edges(b: { x: number, y: number, w: number, h: number }, f: { x: number, y: number, w: number, h: number }) {
	return { left: Math.round(b.x - f.x), top: Math.round(b.y - f.y), right: Math.round(b.x + b.w - f.x - f.w), bottom: Math.round(b.y + b.h - f.y - f.h) }
}
const FLUSH = { left: 0, top: 0, right: 0, bottom: 0 }

/** Whether the frame stays clear of the rail (beside it on desktop, above the bar on phones). */
function frameClear(page: Page) {
	return page.evaluate(() => {
		const f = document.querySelector('body > #content, body > #content-vue')!.getBoundingClientRect()
		const r = document.querySelector('#header')!.getBoundingClientRect()
		return f.right <= r.left + 1 || f.left >= r.right - 1 || f.bottom <= r.top + 1 || f.top >= r.bottom - 1
	})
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

/**
 * Removes the documents these tests create, without a page: a test that ran out of time has
 * none left for its finally. A document left in the root of Files slows every later page of
 * Files down (ONLYOFFICE draws its preview), and with it every other test of the run.
 */
async function removeLeftovers(instance: Instance) {
	const dav = await request.newContext({ baseURL: INSTANCES[instance].base, httpCredentials: { username: USERS.user, password: password('user') } })
	try {
		const root = `/remote.php/dav/files/${USERS.user}/`
		const r = await dav.fetch(root, { method: 'PROPFIND', headers: { Depth: '1' } })
		const names = [...(await r.text()).matchAll(/<d:href>[^<]*\/(nxe-e2e-frame-[^</]+)<\/d:href>/g)].map((m) => m[1]!)
		for (const name of names) {
			await dav.delete(root + name)
		}
	} finally {
		await dav.dispose()
	}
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
			// and keeps working: the palette opens from it (force: the name pill lies over the icon, see shell.spec.ts);
			// narrow windows have "More" instead, with the search in its sheet
			if (await page.locator('.nxe-rail__more').count()) {
				await page.locator('.nxe-rail__more').click()
				await page.locator('.nxe-sheet__search').click()
			} else {
				await page.locator('.nxe-rail__all').click({ force: true })
			}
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

		// the ways apps size a pinned main area from the window instead of the frame
		const WINDOW_SIZED = {
			'100dvh minus a fixed header height (ONLYOFFICE)': 'position: fixed; inset-inline-start: 0; top: 0; width: 100%; height: calc(100dvh - 50px)',
			'100dvh minus --header-height, pulled up by it': 'position: fixed; inset-inline-start: 0; width: 100%; height: calc(100dvh - var(--header-height, 50px)); margin-top: calc(-1 * var(--header-height, 50px))',
			'full window height': 'position: fixed; left: 0; top: 0; width: 100%; height: 100vh',
			'absolute, full window height': 'position: absolute; left: 0; top: 0; width: 100%; height: 100vh',
		}
		for (const [how, css] of Object.entries(WINDOW_SIZED)) {
			test(`a main area sized from the window is fitted to the frame: ${how}`, async ({ as }) => {
				const page = await user(as)
				await open(page, '/apps/files/')
				const box = await sized(page, css)
				expect(box.fitted).toBe(how.startsWith('100dvh minus') || await hasGap(page))
				expect(edges(box, await frameRect(page))).toEqual(FLUSH)
				expect(await underRail(page)).toEqual([])
			})
		}

		test('an area pinned absolute in a box that covers the frame is fitted as well', async ({ as }) => {
			const page = await user(as)
			await open(page, '/apps/files/')
			const box = await page.evaluate(async () => {
				const wrap = document.createElement('div')
				wrap.style.cssText = 'position: absolute; inset: 0'
				const el = document.createElement('div')
				el.style.cssText = 'position: absolute; left: 0; top: 0; width: 100%; height: 100vh'
				wrap.appendChild(el)
				document.querySelector('body > #content, body > #content-vue')!.appendChild(wrap)
				await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
				const r = el.getBoundingClientRect()
				return { x: r.x, y: r.y, w: r.width, h: r.height, fitted: el.hasAttribute('data-nxe-fit') }
			})
			expect(box.fitted).toBe(await hasGap(page))
			expect(edges(box, await frameRect(page))).toEqual(FLUSH)
		})

		test('a page embedded into the frame gets the same rule inside, with its own window as the frame', async ({ as }) => {
			const page = await user(as)
			await open(page, '/apps/files/')
			const inner = await page.evaluate(async () => {
				const frame = document.createElement('iframe')
				frame.style.cssText = 'position: fixed; inset: 0; width: 100%; height: 100%; border: 0'
				frame.srcdoc = '<body style="margin:0"><div id="main" style="position: fixed; left: 0; top: 0; width: 100%; height: calc(100vh - 50px)"></div></body>'
				const loaded = new Promise((r) => frame.addEventListener('load', r, { once: true }))
				document.querySelector('body > #content, body > #content-vue')!.appendChild(frame)
				await loaded
				await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
				const el = frame.contentDocument!.getElementById('main')!
				const r = el.getBoundingClientRect()
				return { x: r.x, y: r.y, w: r.width, h: r.height, vw: frame.contentWindow!.innerWidth, vh: frame.contentWindow!.innerHeight, fitted: el.hasAttribute('data-nxe-fit') }
			})
			expect(inner.fitted).toBe(true)
			expect(edges(inner, { x: 0, y: 0, w: inner.vw, h: inner.vh })).toEqual(FLUSH)
		})

		test('toolbars, sidebars and panels the app pins are left as they are', async ({ as }) => {
			const page = await user(as)
			await open(page, '/apps/files/')
			const frame = await frameRect(page)
			const bar = await sized(page, 'position: fixed; left: 0; top: 0; width: 100%; height: 50px')
			expect(bar).toMatchObject({ fitted: false, h: 50 })
			const side = await sized(page, 'position: fixed; right: 0; top: 0; width: 40%; height: 100vh')
			expect(side.fitted).toBe(false)
			const low = await sized(page, 'position: fixed; left: 0; bottom: 0; width: 100%; height: 40vh')
			expect(low.fitted).toBe(false)
			expect(Math.round(low.y + low.h)).toBe(Math.round(frame.y + frame.h))
		})

		test('an app cannot push the frame past its bottom edge with a minimum height', async ({ as }) => {
			const page = await user(as)
			await open(page, '/apps/files/')
			const before = await frameRect(page)
			await page.addStyleTag({ content: '#body-user #content, #body-user #content-vue { min-height: 2000px }' })
			expect(await frameRect(page)).toEqual(before)
			expect(await frameClear(page)).toBe(true)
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
				// areas the shell fitted to the frame, for the report
				const fitted = await page.locator('[data-nxe-fit]').evaluateAll((els) => els.map((e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + [...e.classList].map((c) => '.' + c).join('')))
				test.info().annotations.push({ type: 'fitted', description: fitted.join(' ') || '–' })
				expect(await railOnTop(page)).toBe(true)
			})
		}
	})
}

test.describe('office apps in the frame', () => {
	test.describe.configure({ timeout: 180_000 })

	test.beforeAll(({ instance }) => removeLeftovers(instance))
	test.afterAll(({ instance }) => removeLeftovers(instance))

	// opened directly, the editor page lies in the frame; opened from Files, ONLYOFFICE embeds
	// its editor page (public layout, no header, still minus 50 px) in an iframe of its own
	for (const d of DEVICES) {
		for (const via of ['directly', 'from Files'] as const) {
			test(`ONLYOFFICE ${d.name}, opened ${via}: the editor fills the frame on all sides, its side panel is free (issue #5)`, async ({ as, instance }) => {
				test.skip(!hasApp(instance, 'onlyoffice'), 'ONLYOFFICE is not installed')
				const { page } = await as('user')
				await page.setViewportSize({ width: d.width, height: d.height })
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
					await page.goto(via === 'directly' ? `/apps/onlyoffice/${made.id}` : `/apps/files/files/${made.id}?dir=/&openfile=true`)
					await page.locator('#nxe-rail').waitFor({ timeout: 20_000 })
					const outer = via === 'directly' ? '#app > iframe' : '#onlyofficeFrame'
					const editor = via === 'directly'
						? page.locator('#app > iframe')
						: page.locator('#onlyofficeFrame').first().contentFrame().locator('#app > iframe')
					await editor.waitFor({ timeout: 60_000 })
					const frame = await frameRect(page)
					await expect.poll(async () => {
						const b = (await editor.boundingBox())!
						return edges({ x: b.x, y: b.y, w: b.width, h: b.height }, frame)
					}, { message: 'editor flush with every edge of the frame' }).toEqual(FLUSH)
					// and the frame itself does not run under the rail (ONLYOFFICE asks for a minimum height)
					expect(await frameClear(page)).toBe(true)
					expect(await underRail(page)).toEqual([])
					expect(await railOnTop(page)).toBe(true)
					// the editor's left side panel (search, comments, navigation) is reachable
					const free = await page.evaluate(({ x, y, outer }) => document.elementFromPoint(x + 20, y + 200)?.matches(outer), { ...frame, outer })
					expect(free).toBe(true)
				} finally {
					await dav(page, 'DELETE', name)
				}
			})
		}
	}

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
