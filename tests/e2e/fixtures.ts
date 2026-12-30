/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { BrowserContext, Page } from '@playwright/test'
import type { Instance, Role } from './env'

import { test as base, expect } from '@playwright/test'
import { statePath } from './env'

interface Fixtures {
	instance: Instance
	as: (role: Role) => Promise<{ ctx: BrowserContext, page: Page, errors: string[] }>
	adminPage: Page
	userPage: Page
}

/** Console errors that come from other apps (not from NX Enhancer) are ignored. */
const FOREIGN = /tiptap|text-|viewer|files_pdfviewer|Failed to load resource|favicon|ResizeObserver loop|webpack|deprecated|\[Vue warn\].*(Nc|files)/i

export const test = base.extend<Fixtures>({
	instance: ['nc35', { option: true }],
	as: async ({ browser, instance }, use) => {
		const opened: BrowserContext[] = []
		await use(async (role) => {
			const ctx = await browser.newContext({ storageState: statePath(instance, role), viewport: { width: 1440, height: 900 } })
			opened.push(ctx)
			const page = await ctx.newPage()
			const errors: string[] = []
			page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
			page.on('console', (m) => {
				// Network status is asserted by the tests themselves
				if (m.type() === 'error' && !/Failed to load resource/.test(m.text()) && (/nxenhancer|NX Enhancer/i.test(m.text() + (m.location().url ?? '')) || !FOREIGN.test(m.text() + ' ' + (m.location().url ?? '')))) {
					errors.push('console: ' + m.text().slice(0, 300) + ' @ ' + (m.location().url ?? ''))
				}
			})
			return { ctx, page, errors }
		})
		for (const c of opened) {
			await c.close()
		}
	},
	adminPage: async ({ as }, use) => {
		const { page, errors } = await as('admin')
		await use(page)
		expect(errors.filter((e) => /nxenhancer/i.test(e)), 'errors from NX Enhancer').toEqual([])
	},
	userPage: async ({ as }, use) => {
		const { page, errors } = await as('user')
		await use(page)
		expect(errors.filter((e) => /nxenhancer/i.test(e)), 'errors from NX Enhancer').toEqual([])
	},
})

export { expect }

export async function open(page: Page, path: string) {
	await page.goto('/index.php' + path)
	await page.waitForLoadState('domcontentloaded')
	await page.locator('#nxe-rail').waitFor({ timeout: 20_000 })
}

/** Calls the app's OCS API from inside the page, with the page's session and CSRF token. */
export async function api(page: Page, method: string, path: string, body?: unknown, opts: { token?: boolean, ocsHeader?: boolean } = {}) {
	return page.evaluate(async ({ method, path, body, opts }) => {
		const headers: Record<string, string> = { Accept: 'application/json', 'Content-Type': 'application/json' }
		if (opts.ocsHeader !== false) {
			headers['OCS-APIRequest'] = 'true'
		}
		if (opts.token !== false) {
			headers.requesttoken = (window as unknown as { OC: { requestToken: string } }).OC.requestToken
		}
		const r = await fetch('/ocs/v2.php/' + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), credentials: 'include' })
		let json: unknown = null
		try {
			json = await r.json()
		} catch {
			// not JSON
		}
		return { status: r.status, json: json as { ocs?: { data?: Record<string, unknown> } } | null }
	}, { method, path, body, opts: { token: opts.token !== false, ocsHeader: opts.ocsHeader !== false } })
}

/**
 * Put the design settings back as they were. In two steps: a chosen design is checked against the
 * own designs that are stored, so both in one request are refused once a test replaced the list.
 *
 * @param page page of the administrator
 * @param before the values read before the test
 */
export async function putThemeBack(page: Page, before: Record<string, unknown>) {
	const { theme_template: chosen, ...rest } = before
	for (const values of [rest, { theme_template: chosen }]) {
		const r = await api(page, 'PUT', 'apps/nxenhancer/api/v1/admin/theme', { values })
		expect(r.status, 'the design settings are back as before the test').toBe(200)
	}
}
