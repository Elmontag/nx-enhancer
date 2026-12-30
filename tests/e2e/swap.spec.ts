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

test('the app bar stands before the scripts of the app are done, with its texts translated after', async ({ userPage: page }) => {
	await page.addInitScript(() => {
		const w = window as unknown as { nxeOrder: string[] }
		w.nxeOrder = []
		new MutationObserver(() => {
			if (!w.nxeOrder.includes('bar') && document.querySelector('#nxe-rail a')) {
				w.nxeOrder.push('bar')
			}
		}).observe(document, { childList: true, subtree: true })
		document.addEventListener('DOMContentLoaded', () => w.nxeOrder.push('scripts done'))
	})
	for (const path of ['/apps/files/', '/apps/dashboard/']) {
		await page.goto(path)
		await expect.poll(() => page.evaluate(() => (window as unknown as { nxeOrder: string[] }).nxeOrder), path).toEqual(['bar', 'scripts done'])
	}
	// rendered before the translations were there, so it has to follow them
	const same = await page.evaluate(() => {
		const all = document.querySelector('.nxe-rail__all .nxe-rail__label')?.textContent
		const table = (window as unknown as { _oc_l10n_registry_translations?: Record<string, Record<string, string>> })._oc_l10n_registry_translations?.nxenhancer
		return all === (table?.['All apps'] ?? 'All apps')
	})
	expect(same).toBe(true)
})

for (const [name, width, height] of [['computer', 1440, 900], ['phone', 390, 844]] as const) {
	test(`the cards of the start page keep their place while they load (${name})`, async ({ userPage: page }) => {
		await page.setViewportSize({ width, height })
		await page.addInitScript(() => {
			const w = window as unknown as { nxeMoved: number }
			w.nxeMoved = 0
			new PerformanceObserver((list) => {
				for (const e of list.getEntries() as unknown as Array<{ value: number, hadRecentInput: boolean }>) {
					w.nxeMoved += e.hadRecentInput ? 0 : e.value
				}
			}).observe({ type: 'layout-shift', buffered: true })
		})
		const reserved = () => page.evaluate(() => (document.querySelector('#app-dashboard .panels') as HTMLElement).style.gridTemplateRows.includes('minmax('))
		// the first visit remembers how high the rows are
		await open(page, '/apps/dashboard/')
		await expect(page.locator('#app-dashboard .panels[data-nxe-cols]')).toBeVisible()
		await expect.poll(reserved, { timeout: 20_000 }).toBe(false)
		expect(await page.evaluate(() => localStorage.getItem('nxe-rows'))).toMatch(/^\{("[a-z0-9]+":\[[\d,]+\],?)+\}$/)
		// the second one has that place free from the start and gives it back once all is there
		await page.reload()
		await expect(page.locator('#app-dashboard .panels[data-nxe-cols]')).toBeVisible()
		await expect.poll(reserved, { timeout: 20_000 }).toBe(false)
		expect(await page.evaluate(() => (window as unknown as { nxeMoved: number }).nxeMoved)).toBeLessThan(0.05)
	})
}
