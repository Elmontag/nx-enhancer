// SPDX-FileCopyrightText: 2026 NX Enhancer contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, open, test } from './fixtures'

/** Notes on every page whether it came in with a transition, and when that was over. */
function watch() {
	const w = window as unknown as { nxeSwap: { used: boolean, done: number } }
	w.nxeSwap = { used: false, done: 0 }
	window.addEventListener('pagereveal', (e) => {
		const t = (e as unknown as { viewTransition: { finished: Promise<void> } | null }).viewTransition
		w.nxeSwap.used = !!t
		void t?.finished.then(() => { w.nxeSwap.done = performance.now() })
	})
}
function swap() {
	return (window as unknown as { nxeSwap: { used: boolean, done: number } }).nxeSwap
}

test('changing apps keeps the old page until the new one stands, and never blocks it', async ({ userPage: page }) => {
	await page.addInitScript(watch)
	await open(page, '/apps/files/')
	await expect(page.locator('#nxe-rail')).toBeVisible()
	// by keyboard: under the mouse the unfolding name lies over the icon
	await page.locator('#nxe-rail a.nxe-rail__item[href*="/apps/dashboard"]').press('Enter')
	await page.waitForURL(/dashboard/)
	await expect.poll(async () => (await page.evaluate(swap)).used).toBe(true)
	// the bar gives way as soon as its successor is there, after four seconds in any case
	await expect.poll(async () => (await page.evaluate(swap)).done, { timeout: 15_000 }).toBeGreaterThan(0)
	await expect(page.locator('#nxe-rail')).toBeVisible()
	expect((await page.evaluate(swap)).done).toBeLessThan(8_000)
})

test('people who asked for less motion get no transition', async ({ userPage: page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' })
	await page.addInitScript(watch)
	await open(page, '/apps/files/')
	await expect(page.locator('#nxe-rail')).toBeVisible()
	// by keyboard: under the mouse the unfolding name lies over the icon
	await page.locator('#nxe-rail a.nxe-rail__item[href*="/apps/dashboard"]').press('Enter')
	await page.waitForURL(/dashboard/)
	await expect(page.locator('#nxe-rail')).toBeVisible()
	expect((await page.evaluate(swap)).used).toBe(false)
})
