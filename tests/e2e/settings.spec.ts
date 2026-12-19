/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { Page } from '@playwright/test'

import AxeBuilder from '@axe-core/playwright'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { occ, ROOT } from './env'
import { api, expect, open, test } from './fixtures'

const MANIFEST = JSON.parse(readFileSync(resolve(ROOT, 'themes/manifest.json'), 'utf8')) as unknown[]

test.describe.configure({ mode: 'serial' })

test('admin switches a module off and on', async ({ adminPage: page, as }) => {
	await page.goto('/index.php/settings/admin/nxenhancer?forceLanguage=en')
	const sw = page.locator('.nxe-module', { hasText: 'Command palette' }).locator('input[type="checkbox"]')
	await expect(sw).toBeChecked()
	try {
		await sw.click({ force: true })
		await expect(page.locator('.nxe-save')).toContainText('Saved')
		const { page: user } = await as('user')
		await open(user, '/apps/files/')
		await expect(user.locator('meta[name="nxenhancer-shell"]')).not.toHaveAttribute('content', /\bpalette\b/)
		await user.keyboard.press('Control+k')
		await expect(user.locator('dialog#nxe-palette[open]')).toHaveCount(0)
	} finally {
		await api(page, 'PUT', 'apps/nxenhancer/api/v1/admin/config', { values: { feature_palette: true } })
	}
})

test('locked defaults are shown as locked to people', async ({ adminPage: page, as }) => {
	await open(page, '/apps/files/')
	await api(page, 'PUT', 'apps/nxenhancer/api/v1/admin/config', { values: { locked_keys: ['dashboard_hero'] } })
	try {
		const { page: user } = await as('user')
		await user.goto('/index.php/settings/user/theming')
		const row = user.locator('.nxe-setting', { hasText: 'Dashboard header' })
		await expect(row).toContainText('set by your administrator')
		await expect(row.locator('input[type="checkbox"]').first()).toBeDisabled()
		const r = await api(user, 'PUT', 'apps/nxenhancer/api/v1/user/config', { values: { dashboard_hero: false } })
		expect(r.status).toBe(400)
	} finally {
		await api(page, 'PUT', 'apps/nxenhancer/api/v1/admin/config', { values: { locked_keys: [] } })
	}
})

test('every default can be locked from the settings page', async ({ adminPage: page }) => {
	await page.goto('/index.php/settings/admin/nxenhancer?forceLanguage=en')
	try {
		let count = 0
		const tiles = page.locator('.nxe-module')
		for (let t = 0; t < await tiles.count(); t++) {
			await tiles.nth(t).locator('.nxe-module__open').click()
			const boxes = page.locator('.nxe-detail .nxe-lock input[type="checkbox"]')
			for (let i = 0; i < await boxes.count(); i++) {
				const saved = page.waitForResponse((r) => r.url().includes('/admin/config') && r.request().method() === 'PUT')
				await boxes.nth(i).check({ force: true })
				expect((await saved).status(), `lock ${count}`).toBe(200)
				count++
			}
		}
		// every default people inherit, each on exactly one tile
		expect(count).toBe(9)
		await expect(page.locator('.nxe-setting__error')).toHaveCount(0)
	} finally {
		await api(page, 'PUT', 'apps/nxenhancer/api/v1/admin/config', { values: { locked_keys: [] } })
	}
})

test('one page for everything: tiles, settings of the chosen one, addresses, the way from Nextcloud\'s design page', async ({ adminPage: page }) => {
	await page.goto('/index.php/settings/admin/theming?forceLanguage=en')
	await page.locator('.nxe-design-link a').click()
	await expect(page).toHaveURL(/\/settings\/admin\/nxenhancer#design$/)
	await expect(page.locator('.nxe-detail h2')).toHaveText('Design')
	await expect(page.locator('.nxe-theme').first()).toBeVisible()
	await expect(page.locator('.nxe-module.is-selected')).toContainText('Design')

	// the settings of a module are with it, the address follows
	await page.locator('.nxe-module', { hasText: 'Announcements' }).locator('.nxe-module__open').click()
	await expect(page).toHaveURL(/#announcements$/)
	await expect(page.getByRole('button', { name: 'New announcement' })).toBeVisible()
	await page.reload()
	await expect(page.locator('.nxe-detail h2')).toHaveText('Announcements')

	// a module that is off hides its settings and says so on its tile
	try {
		await page.locator('.nxe-detail').locator('input[type="checkbox"]').first().click({ force: true })
		await expect(page.locator('.nxe-module', { hasText: 'Announcements' })).toContainText('Off')
		await expect(page.getByRole('button', { name: 'New announcement' })).toHaveCount(0)
	} finally {
		await api(page, 'PUT', 'apps/nxenhancer/api/v1/admin/config', { values: { feature_announcements: true } })
	}

	// who gets the interface: in the head
	await page.getByRole('button', { name: /For everyone/ }).click()
	await expect(page.getByText('People may switch it off for themselves')).toBeVisible()
})

test('the design alone can be delegated: that group sees only the design, the rest stays closed', async ({ instance, userPage: page }) => {
	const group = 'nxe-e2e-design'
	const form = 'OCA\\NxEnhancer\\Settings\\DesignSettings'
	occ(instance, ['group:add', group])
	occ(instance, ['group:adduser', group, 'nxe-e2e-user'])
	occ(instance, ['admin-delegation:add', form, group])
	try {
		await page.goto('/index.php/settings/admin/nxenhancer?forceLanguage=en')
		await expect(page.locator('.nxe-detail h2')).toHaveText('Design')
		await expect(page.locator('.nxe-module')).toHaveCount(0)
		await expect(page.getByRole('button', { name: /For everyone/ })).toHaveCount(0)
		await expect(page.locator('.nxe-theme').first()).toBeVisible()
		expect((await api(page, 'GET', 'apps/nxenhancer/api/v1/admin/theme')).status).toBe(200)
		expect((await api(page, 'GET', 'apps/nxenhancer/api/v1/admin/config')).status).toBe(403)
		expect((await api(page, 'PUT', 'apps/nxenhancer/api/v1/admin/config', { values: { feature_palette: false } })).status).toBe(403)
	} finally {
		occ(instance, ['admin-delegation:remove', form, group])
		occ(instance, ['group:delete', group])
	}
})

test('the administration page fits a phone', async ({ adminPage: page }) => {
	await page.setViewportSize({ width: 360, height: 780 })
	await page.goto('/index.php/settings/admin/nxenhancer?forceLanguage=en#rail')
	await expect(page.locator('.nxe-detail h2')).toHaveText('App rail')
	const overflow = await page.locator('.nxe-admin').evaluate((el) => el.scrollWidth - el.clientWidth)
	expect(overflow).toBeLessThanOrEqual(1)
})

test('"Also on the login page" decides whether visitors see the theme', async ({ adminPage: page, browser, baseURL }) => {
	await open(page, '/apps/files/')
	const get = async () => (await api(page, 'GET', 'apps/nxenhancer/api/v1/admin/theme')).json?.ocs?.data?.values as Record<'theme_template' | 'theme_login', unknown>
	const { theme_template: template, theme_login: login } = await get()
	const links = async () => {
		const ctx = await browser.newContext({ baseURL })
		const visitor = await ctx.newPage()
		await visitor.goto('/index.php/login')
		const n = await visitor.locator('link[href*="/apps/nxenhancer/theme.css"]').count()
		await ctx.close()
		return n
	}
	try {
		await api(page, 'PUT', 'apps/nxenhancer/api/v1/admin/theme', { values: { theme_template: 'wolkenblau', theme_login: true } })
		// Nextcloud caches app settings for a few seconds per server process
		await expect.poll(links, { timeout: 20_000 }).toBe(1)
		await api(page, 'PUT', 'apps/nxenhancer/api/v1/admin/theme', { values: { theme_login: false } })
		await expect.poll(links, { timeout: 20_000 }).toBe(0)
	} finally {
		await api(page, 'PUT', 'apps/nxenhancer/api/v1/admin/theme', { values: { theme_template: template, theme_login: login } })
	}
})

test('a person can switch the interface off for themselves', async ({ userPage: page }) => {
	await page.goto('/index.php/settings/user/theming')
	const sw = page.locator('.nxe-setting', { hasText: 'Use the enhanced interface' }).locator('input[type="checkbox"]').first()
	await expect(sw).toBeChecked()
	try {
		await sw.click({ force: true })
		await expect(page.locator('.nxe-save')).toContainText('Saved')
		await page.goto('/index.php/apps/files/')
		await page.waitForTimeout(1500)
		await expect(page.locator('#nxe-rail')).toHaveCount(0)
		await expect(page.locator('meta[name="nxenhancer-shell"]')).toHaveCount(0)
	} finally {
		await api(page, 'PUT', 'apps/nxenhancer/api/v1/user/config', { values: { optout: false } })
	}
	await open(page, '/apps/files/')
})

test('design: choosing a template serves it, custom CSS is validated', async ({ adminPage: page, as }) => {
	await page.goto('/index.php/settings/admin/nxenhancer?forceLanguage=en#design')
	const cards = page.locator('.nxe-theme:not(.nxe-theme--own, .nxe-theme--add)')
	// "None" plus every bundled template
	await expect(cards).toHaveCount(1 + MANIFEST.length)
	const before = await themeValues(page)
	try {
		await cards.nth(1).click()
		await expect(cards.nth(1)).toHaveAttribute('aria-checked', 'true')
		await expect(page.locator('.nxe-save')).toContainText('Saved')
		await openSupplement(page)
		const css = page.locator('#nxe-css')
		await css.fill('@import url(https://evil.example/x.css);')
		await page.getByRole('button', { name: 'Save CSS' }).click()
		await expect(page.locator('.nxe-setting__error')).toContainText('@import')
		await css.fill(':root { --nxe-e2e: 1; }')
		await page.getByRole('button', { name: 'Save CSS' }).click()
		await expect(page.getByRole('button', { name: 'Save CSS' })).toBeDisabled()
		const { page: user } = await as('user')
		await open(user, '/apps/files/')
		const href = await user.locator('link[href*="/apps/nxenhancer/theme.css"]').getAttribute('href')
		// fetched inside the browser: the dev hostname only resolves there (host-resolver rule)
		const r = await user.evaluate(async (u) => {
			const res = await fetch(u)
			return { type: res.headers.get('content-type') ?? '', nosniff: res.headers.get('x-content-type-options') ?? '', body: await res.text() }
		}, href!)
		expect(r.type).toContain('text/css')
		expect(r.nosniff).toBe('nosniff')
		expect(r.body).toContain('--nxe-e2e: 1')
	} finally {
		await api(page, 'PUT', 'apps/nxenhancer/api/v1/admin/theme', { values: before })
	}
})

test('own designs: switching between them and the templates works, the supplement applies to each', async ({ adminPage: page }) => {
	await page.goto('/index.php/settings/admin/nxenhancer?forceLanguage=en#design')
	await page.locator('.nxe-theme').first().waitFor()
	const before = await themeValues(page)
	const served = () => page.evaluate(async () => (await fetch('/index.php/apps/nxenhancer/theme.css?v=' + Date.now())).text())
	const saved = () => expect(page.locator('.nxe-save')).toContainText('Saved')
	try {
		await page.locator('.nxe-theme--add').click()
		const own = page.locator('.nxe-theme--own').last()
		await expect(own).toHaveAttribute('aria-checked', 'true')
		const editor = page.locator('.nxe-own')
		await editor.getByLabel('Name').fill('E2E design')
		await editor.getByLabel('Based on').selectOption({ label: 'Schmiede' })
		await editor.locator('textarea').fill(':root { --nxe-own-e2e: 1; }')
		await editor.getByRole('button', { name: 'Save design' }).click()
		await expect(own).toContainText('E2E design')
		await saved()
		await openSupplement(page)
		await page.locator('#nxe-css').fill(':root { --nxe-supplement-e2e: 1; }')
		await page.getByRole('button', { name: 'Save CSS' }).click()
		await saved()
		// the page shows it without loading again
		const live = (name: string) => page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name)
		await expect.poll(() => live('--nxe-own-e2e')).toBe('1')
		await expect.poll(() => live('--nxe-supplement-e2e')).toBe('1')
		let css = await served()
		expect(css).toContain('theme template "Schmiede"')
		expect(css).toContain('--nxe-own-e2e: 1')
		expect(css).toContain('--nxe-supplement-e2e: 1')

		// a template replaces the own design, the supplement stays
		await page.locator('.nxe-theme', { hasText: 'Nachtwald' }).click()
		await saved()
		css = await served()
		expect(css).toContain('theme template "Nachtwald"')
		expect(css).not.toContain('--nxe-own-e2e')
		expect(css).toContain('--nxe-supplement-e2e: 1')
		await expect(page.locator('.nxe-own')).toHaveCount(0)
		await expect.poll(() => live('--nxe-own-e2e')).toBe('')
		await expect(page.locator('link[href*="/apps/nxenhancer/theme.css"]')).toHaveCount(1)

		// and back
		await own.click()
		await saved()
		expect(await served()).toContain('--nxe-own-e2e: 1')

		// deleting asks once more; its base takes over
		await editor.getByRole('button', { name: 'Delete design' }).click()
		await editor.getByRole('button', { name: 'Delete “E2E design”' }).click()
		await expect(page.locator('.nxe-theme--own', { hasText: 'E2E design' })).toHaveCount(0)
		await expect(page.locator('.nxe-theme', { hasText: 'Schmiede' })).toHaveAttribute('aria-checked', 'true')
	} finally {
		await api(page, 'PUT', 'apps/nxenhancer/api/v1/admin/theme', { values: before })
	}
})

test('own designs are checked like the CSS: unknown base, foreign addresses, too many', async ({ adminPage: page }) => {
	await open(page, '/apps/files/')
	const before = await themeValues(page)
	const put = (values: Record<string, unknown>) => api(page, 'PUT', 'apps/nxenhancer/api/v1/admin/theme', { values })
	const design = (extra: Record<string, unknown>) => ({ id: 'own-e2e000001', name: 'X', base: '', css: '', ...extra })
	try {
		expect((await put({ theme_own: [design({ base: '../manifest' })] })).status).toBe(400)
		expect((await put({ theme_own: [design({ css: 'a { background: url(https://evil.example/x.png) }' })] })).status).toBe(400)
		expect((await put({ theme_own: [design({ id: 'schmiede' })] })).status).toBe(400)
		expect((await put({ theme_own: [design({ script: 'x' })] })).status).toBe(400)
		expect((await put({ theme_own: Array.from({ length: 9 }, (_, i) => design({ id: 'own-e2e00000' + i })) })).status).toBe(400)
		expect((await put({ theme_template: 'own-e2enotthere' })).status).toBe(400)
		expect((await put({ theme_own: [design({ base: 'bronze' })] })).status).toBe(200)
		expect((await put({ theme_template: 'own-e2e000001' })).status).toBe(200)
	} finally {
		await put(before)
	}
})

test('the settings pages are readable: enough contrast, light and dark', async ({ adminPage: page }) => {
	for (const scheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme: scheme })
		for (const [url, root] of [['/index.php/settings/admin/nxenhancer?forceLanguage=en#design', '.nxe-admin'], ['/index.php/settings/user/theming?forceLanguage=en', '#nxenhancer-personal']] as const) {
			await page.goto(url)
			await page.locator(root).first().waitFor()
			await page.locator('.nxe-about').first().waitFor()
			const axe = await new AxeBuilder({ page }).include(root).withRules(['color-contrast']).analyze()
			expect(axe.violations.flatMap((v) => v.nodes.map((n) => `${scheme} ${url}: ${n.target.join(' ')}`))).toEqual([])
		}
	}
})

test('removing the background works for people and the administration, and their order holds', async ({ instance, as }) => {
	// four waits for Nextcloud's cached app config alone take 16 s; under load the default 60 s run out
	test.setTimeout(120_000)
	const { page } = await as('user')
	const { page: guest } = await as('user')
	await guest.context().clearCookies()
	await open(page, '/apps/dashboard/')
	const read = (key: string) => {
		try {
			return occ(instance, ['config:app:get', 'theming', key]).trim()
		} catch {
			return ''
		}
	}
	const wasDisabled = ['1', 'true', 'yes'].includes(read('disable-user-theming'))
	const personal = (on: boolean) => occ(instance, ['config:app:set', 'theming', 'disable-user-theming', '--type=boolean', `--value=${!on}`])
	const choose = (type: string, body: unknown = {}) => page.evaluate(async ([type, body]) => {
		const r = await fetch('/index.php/apps/theming/background/' + type, { method: 'POST', headers: { 'Content-Type': 'application/json', requesttoken: (window as unknown as { OC: { requestToken: string } }).OC.requestToken }, body: JSON.stringify(body) })
		return r.status
	}, [type, body] as const)
	const meta = page.locator('meta[name="theme-bg"]')
	const look = () => page.evaluate(() => getComputedStyle(document.body, '::before').backgroundImage)
	// cached app config of the web server
	const settle = () => page.waitForTimeout(4000)
	test.skip(read('backgroundMime') !== '', 'this instance has a background of its own')
	try {
		personal(true)
		await settle()
		expect(await choose('shipped', { value: 'hannah-maclean-soft-floral.jpg', color: '#e4d2c1' })).toBe(200)
		await open(page, '/apps/dashboard/')
		await expect(meta).toHaveAttribute('content', 'image')
		expect(await look()).toContain('hannah-maclean')
		expect(await choose('color', { color: '#4a3f6b' })).toBe(200)
		await open(page, '/apps/dashboard/')
		await expect(meta).toHaveAttribute('content', 'color')
		expect(await look()).not.toContain('url(')
		// the administration comes first once personal backgrounds are off
		personal(false)
		occ(instance, ['theming:config', 'background', 'backgroundColor'])
		await settle()
		await open(page, '/apps/dashboard/')
		await expect(meta).toHaveAttribute('content', 'none')
		expect(await look()).not.toContain('url(')
		await guest.goto('/index.php/login')
		expect(await guest.evaluate(() => getComputedStyle(document.body).backgroundImage)).toBe('none')
		// and without either the scene of the template is back
		occ(instance, ['theming:config', '--reset', 'background'])
		await settle()
		await open(page, '/apps/dashboard/')
		await expect(meta).toHaveCount(0)
	} finally {
		occ(instance, ['theming:config', '--reset', 'background'])
		personal(true)
		await settle()
		await choose('default')
		if (wasDisabled) {
			personal(false)
		} else {
			occ(instance, ['config:app:delete', 'theming', 'disable-user-theming'])
		}
	}
})

test('changing the background on Nextcloud\'s page shows at once', async ({ instance, as }) => {
	test.skip(instance === 'nc34', 'personal backgrounds are switched off on this instance')
	const { page } = await as('user')
	await open(page, '/settings/user/theming')
	const meta = page.locator('meta[name="theme-bg"]')
	const row = page.locator('.nxe-choice', { hasText: 'Background' }).locator('.nxe-choice__value > span').last()
	await expect(row).toHaveText('Scene of the template')
	try {
		await page.getByRole('button', { name: /white clouds/ }).click()
		await expect(meta).toHaveAttribute('content', 'image')
		await expect(row).toHaveText('Own picture')
	} finally {
		await page.evaluate(() => fetch('/index.php/apps/theming/background/default', { method: 'POST', headers: { requesttoken: (window as unknown as { OC: { requestToken: string } }).OC.requestToken } }))
	}
})

test('app names and the edge below the header: default, own choice, way back, lock', async ({ userPage: page, adminPage }) => {
	const ADMIN = 'apps/nxenhancer/api/v1/admin/config'
	await open(adminPage, '/apps/files/')
	await open(page, '/settings/user/theming')
	const row = (key: string) => page.locator('.nxe-choice', { has: page.locator('#nxe-' + key) })
	try {
		await expect(row('rail_names')).toContainText('Default of your administration')
		await page.locator('#nxe-hero_edge').selectOption('hard')
		await expect(row('hero_edge')).toContainText('Your choice')
		await open(page, '/apps/dashboard/')
		await expect(page.locator('meta[name="theme-edge"]')).toHaveAttribute('content', 'hard')
		expect(await page.evaluate(() => getComputedStyle(document.body).getPropertyValue('--theme-edge').trim())).toBe('1')
		await open(page, '/settings/user/theming')
		await row('hero_edge').getByRole('button', { name: 'Use the default' }).click()
		await expect(page.locator('#nxe-hero_edge')).toHaveValue('theme')
		expect((await api(adminPage, 'PUT', ADMIN, { values: { rail_names: 'never', locked_keys: ['rail_names'] } })).status).toBe(200)
		await page.waitForTimeout(4000)
		await open(page, '/settings/user/theming')
		await expect(page.locator('#nxe-rail_names')).toBeDisabled()
		await expect(page.locator('#nxe-rail_names')).toHaveValue('never')
		await expect(row('rail_names')).toContainText('Set by your administration')
	} finally {
		await api(page, 'PUT', 'apps/nxenhancer/api/v1/user/config', { values: { hero_edge: null } })
		await api(adminPage, 'PUT', ADMIN, { values: { rail_names: 'hover', locked_keys: [] } })
	}
})

/** What the theme settings are now, to put them back exactly: the instance may be in use with its own designs. */
async function themeValues(page: Page): Promise<Record<string, unknown>> {
	const v = (await api(page, 'GET', 'apps/nxenhancer/api/v1/admin/theme')).json?.ocs?.data?.values as Record<string, unknown> | undefined
	return { theme_template: v?.theme_template ?? '', theme_own: v?.theme_own ?? [], theme_custom_css: v?.theme_custom_css ?? '' }
}

/** The supplement CSS sits in a section that is closed while empty. */
async function openSupplement(page: Page) {
	const details = page.locator('details.nxe-supplement')
	if (!(await details.evaluate((d) => (d as HTMLDetailsElement).open))) {
		await details.locator('summary').click()
	}
}
