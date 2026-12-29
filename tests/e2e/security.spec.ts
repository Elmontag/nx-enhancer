/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * Security: permission boundaries, CSRF, injection through data from other apps.
 */

import { occ, USERS } from './env'
import { api, expect, open, test } from './fixtures'

const XSS = '"><img src=x onerror="window.__nxeXss=1"><svg onload="window.__nxeXss=2">'

test.describe('permission boundaries', () => {
	test('normal accounts cannot read or change administrative settings', async ({ userPage: page }) => {
		await open(page, '/apps/files/')
		for (const [m, p] of [['GET', 'admin/config'], ['PUT', 'admin/config'], ['GET', 'admin/theme'], ['PUT', 'admin/theme']] as const) {
			const r = await api(page, m, 'apps/nxenhancer/api/v1/' + p, m === 'PUT' ? { values: { feature_rail: false, theme_custom_css: 'body{display:none}' } } : undefined)
			expect(r.status, `${m} ${p}`).toBe(403)
		}
	})

	test('people can only write their own, writable keys', async ({ userPage: page }) => {
		await open(page, '/apps/files/')
		for (const values of [{ feature_rail: false }, { locked_keys: [] }, { enabled_groups: [] }, { theme_custom_css: 'x' }, { nope: 1 }]) {
			const r = await api(page, 'PUT', 'apps/nxenhancer/api/v1/user/config', { values })
			expect(r.status, JSON.stringify(values)).toBe(400)
		}
		// a uid parameter is ignored: the session decides whose settings change
		const r = await api(page, 'PUT', 'apps/nxenhancer/api/v1/user/config?uid=admin', { values: { dashboard_hero: true }, uid: 'admin' })
		expect(r.status).toBe(200)
	})

	test('values are type-checked', async ({ userPage: page }) => {
		await open(page, '/apps/files/')
		for (const values of [{ rail_pinned: 'files' }, { rail_pinned: ['../../x'] }, { dashboard_sizes: { 'nxenhancer-today': 'xxl' } }, { line_icons: 'yes' }, { seen_apps: Array.from({ length: 600 }, (_, i) => 'a' + i) }]) {
			const r = await api(page, 'PUT', 'apps/nxenhancer/api/v1/user/config', { values })
			expect(r.status, JSON.stringify(values)).toBe(400)
		}
	})

	test('requests without CSRF protection are refused', async ({ userPage: page }) => {
		await open(page, '/apps/files/')
		const r = await api(page, 'PUT', 'apps/nxenhancer/api/v1/user/config', { values: { dashboard_hero: false } }, { token: false, ocsHeader: false })
		expect(r.status).not.toBe(200)
		expect([401, 403, 412]).toContain(r.status)
	})

	test('anonymous visitors get nothing but the public stylesheet', async ({ browser, baseURL }) => {
		const ctx = await browser.newContext()
		const page = await ctx.newPage()
		await page.goto(baseURL + '/login')
		for (const p of ['user/config', 'user/targets', 'user/recent', 'admin/config', 'admin/theme']) {
			const r = await page.evaluate(async (p) => (await fetch('/ocs/v2.php/apps/nxenhancer/api/v1/' + p, { headers: { 'OCS-APIRequest': 'true' } })).status, p)
			expect(r, p).toBe(401)
		}
		await expect(page.locator('meta[name="nxenhancer-shell"]')).toHaveCount(0)
		expect(await page.evaluate(() => document.querySelectorAll('script[src*="nxenhancer-shell"]').length)).toBe(0)
		const css = await page.evaluate(async () => {
			const r = await fetch('/index.php/apps/nxenhancer/theme.css?v=<script>')
			return { type: r.headers.get('content-type'), nosniff: r.headers.get('x-content-type-options'), body: await r.text() }
		})
		expect(css.type).toContain('text/css')
		expect(css.nosniff).toBe('nosniff')
		expect(css.body).not.toContain('<script>')
		await ctx.close()
	})

	test('normal accounts do not receive admin widgets or admin data', async ({ userPage: page }) => {
		await open(page, '/apps/dashboard/')
		// @nc-compat 36+: one JSON document (read through window._nc_initial_state); before, a hidden base64 input
		const state = await page.evaluate(() => {
			const map = (window as unknown as { _nc_initial_state?: { getState?: (app: string, key: string) => unknown } })._nc_initial_state
			const value = map?.getState?.('nxenhancer', 'widgets')
			return value !== undefined ? JSON.stringify(value) : document.querySelector('#initial-state-nxenhancer-widgets')?.getAttribute('value') ?? ''
		})
		expect(state.startsWith('{') ? state : atobSafe(state)).toContain('"isAdmin":false')
		await expect(page.locator('[data-nxe-widget="nxenhancer-accounts"]')).toHaveCount(0)
		const r = await page.evaluate(async () => (await fetch('/ocs/v2.php/cloud/users/details', { headers: { 'OCS-APIRequest': 'true', Accept: 'application/json' } })).status)
		expect(r).toBe(403) // server-side rule, unchanged by the app
	})
})

function atobSafe(s: string): string {
	try {
		return Buffer.from(s, 'base64').toString('utf8')
	} catch {
		return ''
	}
}

test('data from other apps is shown as text, never as markup', async ({ userPage: page, instance }) => {
	await open(page, '/apps/files/')
	// A file, an event and a notification carrying markup
	await page.evaluate(async (xss) => {
		const w = window as unknown as { OC: { requestToken: string, getCurrentUser: () => { uid: string } } }
		const uid = encodeURIComponent(w.OC.getCurrentUser().uid)
		const h = { requesttoken: w.OC.requestToken }
		await fetch(`/remote.php/dav/files/${uid}/${encodeURIComponent('x' + xss.replace(/\//g, '') + '.md')}`, { method: 'PUT', body: '# hi', headers: h })
		const now = new Date()
		const p = (n: number) => String(n).padStart(2, '0')
		const d = `${now.getUTCFullYear()}${p(now.getUTCMonth() + 1)}${p(now.getUTCDate())}`
		const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//e2e//EN', 'BEGIN:VEVENT', 'UID:nxe-e2e-xss', `DTSTAMP:${d}T000000Z`, `DTSTART:${d}T235000Z`, `DTEND:${d}T235500Z`, 'SUMMARY:' + xss.replace(/[,;]/g, ''), 'LOCATION:' + xss.replace(/[,;]/g, ''), 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n')
		await fetch(`/remote.php/dav/calendars/${uid}/personal/nxe-e2e-xss.ics`, { method: 'PUT', body: ics, headers: { ...h, 'Content-Type': 'text/calendar' } })
	}, XSS)
	occ(instance, ['notification:generate', USERS.user, XSS.slice(0, 200), '-l', XSS])

	await open(page, '/apps/dashboard/')
	await page.waitForTimeout(4000)
	await page.keyboard.press('Control+k')
	await page.locator('.nxe-pal__input').fill('onerror')
	await page.waitForTimeout(2500)
	await page.keyboard.press('Escape')

	expect(await page.evaluate(() => (window as unknown as { __nxeXss?: number }).__nxeXss)).toBeUndefined()
	expect(await page.locator('.nxe-widget img[src="x"], .nxe-widget svg[onload], #nxe-palette img[src="x"]').count()).toBe(0)
	// and the texts are really there, as text
	await expect(page.locator('[data-nxe-widget="nxenhancer-inbox"]')).toContainText('onerror')
	await expect(page.locator('[data-nxe-widget="nxenhancer-continue"]')).toContainText('onerror')

	// clean up
	await page.evaluate(async () => {
		const w = window as unknown as { OC: { requestToken: string, getCurrentUser: () => { uid: string } } }
		const uid = encodeURIComponent(w.OC.getCurrentUser().uid)
		await fetch(`/remote.php/dav/calendars/${uid}/personal/nxe-e2e-xss.ics`, { method: 'DELETE', headers: { requesttoken: w.OC.requestToken } })
	})
	await api(page, 'DELETE', 'apps/notifications/api/v2/notifications')
})

test('when the session ends, nothing of the start page stays in the browser', async ({ userPage: page }) => {
	const kept = () => page.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith('nxe')))
	// left open: Nextcloud notices it with the next request, clears the storage and goes to the login
	await open(page, '/apps/dashboard/')
	await expect.poll(async () => (await kept()).length).toBeGreaterThan(3)
	const cookies = await page.context().cookies()
	await page.context().clearCookies()
	await page.evaluate(() => { fetch('/ocs/v2.php/cloud/user?format=json', { headers: { 'OCS-APIRequest': 'true' } }) })
	await page.waitForURL(/\/login/)
	await expect.poll(kept).toEqual([])

	// opened again later: the login page comes at once, Nextcloud clears nothing then
	await page.context().addCookies(cookies)
	await open(page, '/apps/dashboard/')
	await expect.poll(async () => (await kept()).length).toBeGreaterThan(3)
	await page.context().clearCookies()
	await page.goto('/index.php/apps/dashboard/')
	await page.waitForURL(/\/login/)
	await expect.poll(kept).toEqual([])
})
