// SPDX-FileCopyrightText: 2026 NX Enhancer contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// One selector can cost more than everything else we do: html:has(meta[…]) and a :has() before a
// placeholder each took 1.5 s of style work while Files loads (lib/Service/PageMarks.php). Such a
// rule looks harmless and shows nowhere but here. Compared with the same page without the app, in
// the same browser, so it holds on any computer.
import type { Page } from '@playwright/test'

import { expect, test } from './fixtures'

/**
 * Milliseconds the browser spends on styles while Files loads.
 *
 * @param page a page that has not loaded anything yet
 */
async function styleWork(page: Page): Promise<number> {
	const cdp = await page.context().newCDPSession(page)
	let us = 0
	cdp.on('Tracing.dataCollected', (e) => {
		for (const x of e.value as Array<{ name?: string, dur?: number }>) {
			us += x.name === 'UpdateLayoutTree' ? x.dur ?? 0 : 0
		}
	})
	await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline'] } })
	await page.goto('/apps/files/files')
	await page.locator('.files-list__row').first().waitFor({ state: 'attached' })
	await page.waitForTimeout(2000)
	const done = new Promise((resolve) => cdp.once('Tracing.tracingComplete', resolve))
	await cdp.send('Tracing.end')
	await done
	return us / 1000
}

test('our styles do not slow the page down', async ({ userPage: page, browserName }) => {
	test.skip(browserName !== 'chromium', 'measured with the tools of Chromium')
	const ours = await styleWork(page)
	const plain = await page.context().newPage()
	await plain.route(/nxenhancer/, (route) => route.abort())
	const without = await styleWork(plain)
	await plain.close()
	expect(ours, `${Math.round(ours)} ms, without the app ${Math.round(without)} ms`).toBeLessThan(without * 2.2 + 150)
})
