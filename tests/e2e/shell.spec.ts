/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * Click and flow tests: rail, palette, emergency switch.
 */

import { api, expect, open, test } from './fixtures'

test.describe('app rail', () => {
	test('shows pinned apps and marks the current one', async ({ userPage: page }) => {
		await open(page, '/apps/files/')
		const items = page.locator('#nxe-rail a.nxe-rail__item')
		expect(await items.count()).toBeGreaterThan(2)
		await expect(page.locator('#nxe-rail a[aria-current="page"]')).toHaveAttribute('href', /\/apps\/files\//)
		await expect(page.locator('meta[name="nxenhancer-shell"]')).toHaveAttribute('content', /\brail\b/)
	})

	test('all icons of the rail share one axis', async ({ userPage: page }) => {
		await open(page, '/apps/files/')
		const centers = await page.evaluate(() => [...document.querySelectorAll('#nxe-rail .nxe-rail__item, #header .header-end button')]
			// closed menus may stay in the page, hidden (Nextcloud 36 keeps the account menu's list)
			.filter((e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }))
			.map((e) => e.getBoundingClientRect())
			.filter((r) => r.width > 0)
			.map((r) => Math.round(r.left + r.width / 2)))
		expect(centers.length).toBeGreaterThan(5)
		expect(new Set(centers).size, centers.join(' ')).toBe(1)
	})

	test('navigates with a click and the keyboard', async ({ userPage: page }) => {
		await open(page, '/apps/files/')
		const dash = page.locator('#nxe-rail a[href*="/apps/dashboard/"]')
		await dash.click({ force: true }) // the unfolded name lies on the icon and passes the click on
		await page.waitForURL(/\/apps\/dashboard\//)
		await page.locator('#nxe-rail').waitFor()
		await page.locator('#nxe-rail a.nxe-rail__item').first().focus()
		await page.keyboard.press('ArrowDown')
		const focused = await page.evaluate(() => document.activeElement?.getAttribute('data-index'))
		expect(focused).toBe('1')
	})

	test('context menu moves and removes apps and the choice is saved', async ({ userPage: page }) => {
		await open(page, '/apps/files/')
		const first = page.locator('#nxe-rail a.nxe-rail__item').first()
		const id = (await first.getAttribute('href'))!
		await first.click({ button: 'right', force: true })
		const menu = page.getByRole('menu')
		await expect(menu).toBeVisible()
		await menu.getByRole('menuitem').nth(1).click() // move down
		await expect(page.locator('#nxe-rail a.nxe-rail__item').nth(1)).toHaveAttribute('href', id)
		await page.locator('#nxe-rail a.nxe-rail__item').nth(1).click({ button: 'right', force: true })
		await page.getByRole('menu').getByRole('menuitem').last().click() // remove
		await expect(page.locator(`#nxe-rail a.nxe-rail__item[href="${id}"]`)).toHaveCount(0)
		await page.waitForTimeout(800) // debounced save
		const saved = await api(page, 'GET', 'apps/nxenhancer/api/v1/user/config')
		expect(saved.json?.ocs?.data?.values).toMatchObject({ rail_customized: true })
		expect((saved.json?.ocs?.data?.values as { rail_pinned: string[] }).rail_pinned.length).toBeGreaterThan(0)
		// back to the defaults
		await api(page, 'PUT', 'apps/nxenhancer/api/v1/user/config', { values: { rail_pinned: [], rail_customized: false } })
	})
})

test.describe('command palette', () => {
	test('opens with Ctrl+K, finds apps and closes with Escape', async ({ userPage: page }) => {
		await open(page, '/apps/files/')
		await page.keyboard.press('Control+k')
		const pal = page.locator('dialog#nxe-palette')
		await expect(pal).toBeVisible()
		await expect(page.locator('.nxe-pal__input')).toBeFocused()
		await page.keyboard.type('dash')
		await expect(pal.locator('.nxe-tile[data-app="dashboard"]')).toBeVisible()
		await page.keyboard.press('Escape')
		await expect(pal).toBeHidden()
	})

	test('Enter opens the first match', async ({ userPage: page }) => {
		await open(page, '/apps/files/')
		await page.locator('.nxe-rail__all').click({ force: true })
		await page.locator('.nxe-pal__input').fill('dashboard')
		await page.keyboard.press('Enter')
		await page.waitForURL(/\/apps\/dashboard\//)
	})

	test('shows the manage-apps link only to administrators', async ({ userPage, adminPage }) => {
		await open(userPage, '/apps/files/')
		await userPage.keyboard.press('Control+k')
		await expect(userPage.locator('.nxe-pal__foot a[href*="/settings/apps"]')).toHaveCount(0)
		await open(adminPage, '/apps/files/')
		await adminPage.keyboard.press('Control+k')
		await expect(adminPage.locator('.nxe-pal__foot a[href*="/settings/apps"]')).toHaveCount(1)
	})
})

test('emergency switch turns the interface off and on in this browser', async ({ userPage: page }) => {
	await page.goto('/index.php/apps/files/?nxe=off')
	await page.locator('#content, #content-vue').first().waitFor()
	await page.waitForTimeout(1000)
	await expect(page.locator('#nxe-rail')).toHaveCount(0)
	await expect(page.locator('meta[name="nxenhancer-shell"]')).toHaveCount(0)
	await page.goto('/index.php/apps/files/')
	await page.waitForTimeout(1000)
	await expect(page.locator('#nxe-rail')).toHaveCount(0)
	await page.goto('/index.php/apps/files/?nxe=on')
	await expect(page.locator('#nxe-rail')).toBeVisible()
})
