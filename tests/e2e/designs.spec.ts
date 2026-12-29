// SPDX-FileCopyrightText: 2026 NX Enhancer contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// How designs are put together: one frame for all templates, fonts as files, and rules the app
// fills in for own designs that hold only values.
import type { Page } from '@playwright/test'

import { readFileSync } from 'node:fs'
import { api, expect, open, putThemeBack, test } from './fixtures'

test.describe.configure({ mode: 'serial' })

const THEME = 'apps/nxenhancer/api/v1/admin/theme'
const TEMPLATES = JSON.parse(readFileSync(new URL('../../themes/manifest.json', import.meta.url), 'utf8')) as Array<{ id: string, name: string }>
const OWN = 'own-e2e00000001'

/** What the design settings hold now. */
async function values(page: Page): Promise<Record<string, unknown>> {
	const v = (await api(page, 'GET', THEME)).json!.ocs!.data!.values as Record<string, unknown>
	expect(Array.isArray(v.theme_own), 'own designs are known, they are put back at the end').toBe(true)
	return { theme_template: v.theme_template, theme_own: v.theme_own, theme_custom_css: v.theme_custom_css }
}
/** The stylesheet as served now; the server remembers settings for a few seconds. */
const served = (page: Page) => page.evaluate(async () => (await fetch('/index.php/apps/nxenhancer/theme.css?v=' + Date.now())).text())

/**
 * Texts and icons too weak to read once a contrast theme of Nextcloud is chosen, on a device that is set
 * the other way round. The attributes are those Nextcloud writes; its stylesheets are on every page.
 */
async function weakInHighContrast(page: Page): Promise<string[]> {
	const weak: string[] = []
	// colours must not be read halfway through a transition
	await page.addStyleTag({ content: '*, *::before { transition: none !important }' })
	for (const [theme, device] of [['dark-highcontrast', 'light'], ['light-highcontrast', 'dark']] as const) {
		await page.emulateMedia({ colorScheme: device })
		weak.push(...await page.evaluate((theme) => {
			const body = document.body
			const before = [...body.attributes].filter((a) => a.name.startsWith('data-theme'))
			before.forEach((a) => body.removeAttribute(a.name))
			body.setAttribute('data-theme-' + theme, '')
			body.setAttribute('data-themes', theme)
			const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
			const rgba = (color: string) => {
				c.clearRect(0, 0, 1, 1)
				c.fillStyle = color
				c.fillRect(0, 0, 1, 1)
				return [...c.getImageData(0, 0, 1, 1).data]
			}
			const light = (p: number[]) => [0.2126, 0.7152, 0.0722].reduce((sum, w, i) => sum + w * ((p[i]! / 255) <= 0.04045 ? p[i]! / 255 / 12.92 : ((p[i]! / 255 + 0.055) / 1.055) ** 2.4), 0)
			const out: string[] = []
			for (const s of ['.nxe-rail__item:not(.is-active) .nxe-icon', '.nxe-rail__item.is-active .nxe-icon', '.app-navigation-entry:not(.active) .app-navigation-entry__name', '.app-navigation-entry.active .app-navigation-entry__name', '.files-list__row-name-link', '.files-list__column-sort-button']) {
				const e = document.querySelector(s)
				if (!e) {
					continue
				}
				let ground = e.parentElement
				while (ground && rgba(getComputedStyle(ground).backgroundColor)[3]! < 250) {
					ground = ground.parentElement
				}
				const [a, b] = [light(rgba(getComputedStyle(e).color)), light(rgba(getComputedStyle(ground ?? body).backgroundColor))]
				const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
				if (ratio < 7) {
					out.push(`${theme} ${s} ${ratio.toFixed(1)}`)
				}
			}
			body.removeAttribute('data-theme-' + theme)
			before.forEach((a) => body.setAttribute(a.name, a.value))
			return out
		}, theme))
	}
	await page.emulateMedia({ colorScheme: null })
	return weak
}

test('every template comes with the shared frame and its fonts, and carries the page', async ({ adminPage: page }) => {
	test.setTimeout(150_000)
	await open(page, '/apps/files/')
	const before = await values(page)
	const looks = new Set<string>()
	try {
		expect((await api(page, 'PUT', THEME, { values: { theme_custom_css: '' } })).status).toBe(200)
		for (const { id, name } of TEMPLATES) {
			expect((await api(page, 'PUT', THEME, { values: { theme_template: id } })).status, id).toBe(200)
			await expect.poll(async () => (await served(page)).includes(`theme template "${name}"`), { message: id, timeout: 20_000 }).toBe(true)
			const css = await served(page)
			expect(css, id + ': no mark of the frame is left over').not.toMatch(/@(root|light|dark) \*\//)
			// fonts are linked files, not part of the stylesheet
			expect(css).not.toContain('data:font')
			const fonts = [...new Set([...css.matchAll(/url\(["']?([^"')]+\.woff2[^"')]*)/g)].map((m) => m[1]!))]
			for (const f of fonts) {
				const r = await page.evaluate(async (u) => {
					const x = await fetch(u)
					return [x.status, (await x.arrayBuffer()).byteLength]
				}, f)
				expect(r[0], f).toBe(200)
				expect(r[1], f).toBeGreaterThan(5000)
			}
			await open(page, '/apps/files/')
			// frame: the bar at the left edge, the app beside it, nothing runs out of the window
			const at = await page.evaluate(() => {
				const box = (s: string) => document.querySelector(s)!.getBoundingClientRect()
				const s = getComputedStyle(document.body)
				return { rail: box('#nxe-rail').right, content: box('#content, #content-vue').left, over: document.documentElement.scrollWidth - innerWidth, look: s.getPropertyValue('--color-primary-element') + s.getPropertyValue('--theme-plain') + s.fontFamily, fonts: [...document.fonts].filter((f) => f.status === 'error').map((f) => f.family) }
			})
			expect(at.content, id).toBeGreaterThanOrEqual(at.rail - 1)
			expect(at.over, id).toBeLessThanOrEqual(0)
			expect(at.fonts, id).toEqual([])
			looks.add(at.look)
			expect(await weakInHighContrast(page), id).toEqual([])
		}
		expect(looks.size, 'each looks different').toBe(TEMPLATES.length)
	} finally {
		await putThemeBack(page, before)
	}
})

test('an own design of values gets the rules from the app; unfolded names match the bar', async ({ adminPage: page }) => {
	await open(page, '/apps/files/')
	const before = await values(page)
	const css = `/* nxe-rules: base open */
:root, body { --nxs-btn2: rgba(0, 90, 160, .2); --nxs-active-rail: rgba(200, 60, 0, .3); --nxs-r-btn: 17px; --nxs-r-card: 5px; --nxs-btn2-edge: inset 0 0 0 1px rgb(0, 90, 160); --nxs-edge: none; --nxs-float: rgb(1, 2, 3); --nxs-shadow-float: none; }`
	try {
		// first the design, then choosing it: an unknown one is refused
		expect((await api(page, 'PUT', THEME, { values: { theme_own: [...before.theme_own as unknown[], { id: OWN, name: 'E2E rules', base: 'wolkenblau', css }] } })).status).toBe(200)
		expect((await api(page, 'PUT', THEME, { values: { theme_template: OWN } })).status).toBe(200)
		await expect.poll(async () => (await served(page)).includes('--nxs-r-btn: 17px'), { timeout: 20_000 }).toBe(true)
		const all = await served(page)
		expect(all).toContain('.nxe-pill.is-active')
		await open(page, '/apps/files/')
		// the summary below the list lies on the sheet, not on a box of its own
		await page.locator('.files-list__row').first().waitFor()
		expect(await weakInHighContrast(page)).toEqual([])
		await expect(page.locator('.files-list__tfoot')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
		const looks: string[] = []
		for (const item of [page.locator('.nxe-rail__item.is-active').first(), page.locator('.nxe-rail__list .nxe-rail__item:not(.is-active)').first()]) {
			await page.mouse.move(700, 500)
			await expect(page.locator('.nxe-pill')).toHaveCount(0)
			const box = (await item.boundingBox())!
			await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
			const pill = page.locator('.nxe-pill.is-open')
			await expect(pill).toBeVisible()
			const p = await pill.evaluate((e) => {
				const s = getComputedStyle(e)
				return { radius: s.borderTopLeftRadius, color: s.backgroundColor, image: s.backgroundImage }
			})
			expect(p.radius, 'shape of the entry').toBe(await item.evaluate((e) => getComputedStyle(e).borderTopLeftRadius))
			expect(p.radius).toBe('17px')
			expect(p.color, 'not the colour of menus').not.toBe('rgb(1, 2, 3)')
			expect(p.color, 'opaque: it lies over other text').toMatch(/^rgb\(/)
			looks.push(p.image)
		}
		expect(looks[0]).toContain('200, 60, 0')
		expect(looks[1]).toContain('0, 90, 160')
	} finally {
		await api(page, 'PUT', THEME, { values: { theme_template: before.theme_template } })
		await putThemeBack(page, before)
	}
})

test('the empty sheet shown while an app loads never covers an app that is only a frame', async ({ adminPage: page }) => {
	await open(page, '/apps/files/')
	const before = await values(page)
	try {
		expect((await api(page, 'PUT', THEME, { values: { theme_own: [...before.theme_own as unknown[], { id: OWN, name: 'E2E frame', base: 'wolkenblau', css: '/* nxe-rules: base open */\n:root, body { --nxs-panel: rgb(1, 2, 3); }' }] } })).status).toBe(200)
		expect((await api(page, 'PUT', THEME, { values: { theme_template: OWN } })).status).toBe(200)
		await expect.poll(async () => (await served(page)).includes('--nxs-panel: rgb(1, 2, 3)'), { timeout: 20_000 }).toBe(true)
		await open(page, '/apps/files/')
		const sheet = (inner: string) => page.evaluate((html) => {
			const c = document.querySelector('body > :is(#content, #content-vue)')!
			c.innerHTML = '<h1 class="hidden-visually">App</h1>' + html
			return getComputedStyle(c, '::before').content !== 'none'
		}, inner)
		expect(await sheet(''), 'while loading').toBe(true)
		expect(await sheet('<div id="content"></div>'), 'while loading, with a place to mount').toBe(true)
		expect(await sheet('<iframe></iframe>'), 'Element, external sites').toBe(false)
		expect(await sheet('<div><p>An app of its own kind</p></div>')).toBe(false)
		expect(await sheet('<div class="app-content"></div>')).toBe(false)
	} finally {
		await api(page, 'PUT', THEME, { values: { theme_template: before.theme_template } })
		await putThemeBack(page, before)
	}
})

test('an own design leaves room for an announcement and the edge to the person, and marks the open app at the edge', async ({ adminPage: page }) => {
	const CONFIG = 'apps/nxenhancer/api/v1/admin/config', MINE = 'apps/nxenhancer/api/v1/user/config'
	await open(page, '/apps/files/')
	const before = await values(page)
	const announcements = (await api(page, 'GET', CONFIG)).json?.ocs?.data?.values?.announcements ?? []
	const css = '/* nxe-rules: base edge */\n:root { --theme-edge: 0; --nxs-mark: 0; }'
	try {
		expect((await api(page, 'PUT', THEME, { values: { theme_own: [...before.theme_own as unknown[], { id: OWN, name: 'E2E edge', base: 'wolkenblau', css }] } })).status).toBe(200)
		expect((await api(page, 'PUT', THEME, { values: { theme_template: OWN } })).status).toBe(200)
		expect((await api(page, 'PUT', MINE, { values: { hero_edge: 'hard', dismissed_announcements: [] } })).status).toBe(200)
		expect((await api(page, 'PUT', CONFIG, { values: { announcements: [{ id: 'e2edesign1', title: 'Maintenance tonight', level: 'critical' }] } })).status).toBe(200)
		await expect.poll(async () => (await served(page)).includes('--nxs-mark: 0'), { timeout: 20_000 }).toBe(true)
		await open(page, '/apps/dashboard/')
		await page.locator('#nxe-announcements .nxe-ann').waitFor()
		const boxes = () => page.evaluate(() => {
			const box = (s: string) => document.querySelector(s)!.getBoundingClientRect()
			const item = box('.nxe-rail__item.is-active'), mark = getComputedStyle(document.querySelector('.nxe-rail__item.is-active')!, '::before')
			return { banner: box('#nxe-announcements').bottom, top: box('body > #content').top, bottom: box('body > #content').bottom, edge: getComputedStyle(document.body).getPropertyValue('--theme-edge').trim(), left: item.left + Number.parseFloat(mark.left), height: mark.height, shown: mark.opacity }
		})
		await expect.poll(async () => { const b = await boxes(); return b.top >= b.banner }).toBe(true)
		const b = await boxes()
		expect(b.bottom).toBeLessThanOrEqual(900)
		expect(b.edge, 'the choice of the person beats the design').toBe('1')
		expect([b.left, b.height, b.shown], 'at the edge of the window').toEqual([0, '30px', '1'])
	} finally {
		await api(page, 'PUT', CONFIG, { values: { announcements } })
		await api(page, 'PUT', MINE, { values: { hero_edge: null } })
		await api(page, 'PUT', THEME, { values: { theme_template: before.theme_template } })
		await putThemeBack(page, before)
	}
})

test('the building blocks of a design never change what a person has set', async ({ adminPage: page }) => {
	const MINE = 'apps/nxenhancer/api/v1/user/config'
	await open(page, '/apps/files/')
	const before = await values(page)
	const css = '/* nxe-rules: base knot bar cards head band events bold */\n:root, body { --nxs-r-card: 21px; --nxs-r-frame: 21px; --nxs-gap: 12px; }'
	const set = (v: Record<string, unknown>) => api(page, 'PUT', MINE, { values: { hero_edge: null, rail_names: null, ui_density: null, today_place: null, ...v } })
	const look = async () => {
		await open(page, '/apps/dashboard/')
		await page.locator('.nxe-hero').waitFor()
		return page.evaluate(() => {
			const px = (s: string) => Number.parseFloat(getComputedStyle(document.querySelector(s)!).width)
			return {
				rail: getComputedStyle(document.body).getPropertyValue('--nxe-rail-w').trim(),
				item: px('.nxe-rail__item.is-active'),
				round: getComputedStyle(document.querySelector('.nxe-hero')!).borderTopLeftRadius,
				wide: document.documentElement.scrollWidth - innerWidth,
				today: !!document.querySelector('.nxe-hero__slot--today:not(:empty)'),
			}
		})
	}
	try {
		expect((await api(page, 'PUT', THEME, { values: { theme_own: [...before.theme_own as unknown[], { id: OWN, name: 'E2E blocks', base: 'wolkenblau', css }] } })).status).toBe(200)
		expect((await api(page, 'PUT', THEME, { values: { theme_template: OWN } })).status).toBe(200)
		await expect.poll(async () => (await served(page)).includes('--nxs-r-card: 21px'), { timeout: 20_000 }).toBe(true)
		await set({ today_place: 'card' })
		expect(await look()).toEqual({ rail: '88px', item: 44, round: '21px', wide: 0, today: false })
		await set({ rail_names: 'always', ui_density: 'large', today_place: 'header' })
		expect(await look(), 'names and size decide the bar, the place of Today stays').toEqual({ rail: '92px', item: 84, round: '21px', wide: 0, today: true })
		await set({ hero_edge: 'hard', today_place: 'card' })
		expect((await look()).round, 'the hard edge beats the card').toBe('0px')
	} finally {
		await set({})
		await api(page, 'PUT', THEME, { values: { theme_template: before.theme_template } })
		await putThemeBack(page, before)
	}
})

test('an own design cannot bring in anything from outside, however it is written', async ({ adminPage: page }) => {
	await open(page, '/apps/files/')
	const before = await values(page)
	const send = (css: string, name = 'E2E attack') => api(page, 'PUT', THEME, { values: { theme_own: [...before.theme_own as unknown[], { id: OWN, name, base: '', css }] } })
	try {
		for (const css of [
			'a { background: url(https://evil.example/x.png) }',
			'a { background: u\\72l("//evil.example/x.png") }',
			'@\\69mport "https://evil.example/x.css";',
			'a { background: image-set("https://evil.example/x.png" 1x) }',
			'</style><script>alert(1)</script>',
			'a { background: url(javascript:alert(1)) }',
			'a { color: red } /* left open',
		]) {
			expect((await send(css)).status, css).toBe(400)
		}
		// text that would turn into rules if the app rewrote it carelessly; and SQL is only text
		const text = 'x { content: "/* nxe-rules: base */} a{background:url(https://evil.example/x.png)} b{content:" }'
		const name = "'); DROP TABLE oc_appconfig; --"
		expect((await send(text, name)).status).toBe(200)
		expect((await api(page, 'PUT', THEME, { values: { theme_template: OWN } })).status).toBe(200)
		await expect.poll(async () => (await served(page)).includes(text.slice(text.indexOf('{'))), { timeout: 20_000 }).toBe(true)
		expect(((await values(page)).theme_own as Array<{ name: string }>).at(-1)!.name, 'kept as it was typed').toBe(name)
		const outside: string[] = []
		page.on('request', (r) => { if (r.url().includes('evil.example')) { outside.push(r.url()) } })
		await open(page, '/apps/files/')
		expect(outside).toEqual([])
	} finally {
		await api(page, 'PUT', THEME, { values: { theme_template: before.theme_template } })
		await putThemeBack(page, before)
	}
})
