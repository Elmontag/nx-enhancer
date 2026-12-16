/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * Continuous playback, generic: any app that plays an <audio>/<video> element.
 * The test plays a generated WAV from the user's own files inside the Files app.
 */

import type { Page } from '@playwright/test'

import { expect, open, test } from './fixtures'

export async function startAudio(page: Page) {
	await page.evaluate(async () => {
		const w = window as unknown as { OC: { requestToken: string, getCurrentUser: () => { uid: string } } }
		// two minutes of a quiet 440 Hz tone, 8 kHz mono 8 bit
		const rate = 8000
		const n = rate * 120
		const buf = new Uint8Array(44 + n)
		const dv = new DataView(buf.buffer)
		const s = (o: number, t: string) => [...t].forEach((c, i) => dv.setUint8(o + i, c.charCodeAt(0)))
		s(0, 'RIFF'); dv.setUint32(4, 36 + n, true); s(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true)
		dv.setUint32(24, rate, true); dv.setUint32(28, rate, true); dv.setUint16(32, 1, true); dv.setUint16(34, 8, true); s(36, 'data'); dv.setUint32(40, n, true)
		for (let i = 0; i < n; i++) {
			buf[44 + i] = 128 + Math.round(8 * Math.sin((2 * Math.PI * 440 * i) / rate))
		}
		const url = `/remote.php/dav/files/${encodeURIComponent(w.OC.getCurrentUser().uid)}/nxe-e2e-tone.wav`
		await fetch(url, { method: 'PUT', body: buf, headers: { requesttoken: w.OC.requestToken } })
		const a = document.createElement('audio')
		a.id = 'nxe-test-audio'
		a.src = url
		document.body.append(a)
		await a.play()
	})
	await expect.poll(() => page.evaluate(() => !(document.getElementById('nxe-test-audio') as HTMLAudioElement).paused)).toBe(true)
}

test('music keeps playing while switching apps, and the mini player controls it', async ({ userPage: page }) => {
	await open(page, '/apps/files/')
	await startAudio(page)
	// the page that plays has controls of its own
	await expect(page.locator('.nxe-rail__player')).toHaveCount(0)

	// Open another app: it appears on the stage, the playing page stays underneath
	await page.locator('#nxe-rail a[href*="/apps/dashboard/"]').click({ force: true })
	const stage = page.locator('#nxe-stage')
	await expect(stage).toBeVisible()
	await expect(page).toHaveURL(/\/apps\/dashboard\//)
	const frame = page.frameLocator('#nxe-stage')
	await expect(frame.locator('#nxe-rail')).toBeVisible({ timeout: 30_000 })
	expect(await page.evaluate(() => (document.getElementById('nxe-test-audio') as HTMLAudioElement).paused)).toBe(false)

	// The cover in the rail unfolds to the controls
	await frame.locator('.nxe-rail__player').hover({ force: true })
	const mini = frame.locator('.nxe-player--pill')
	await expect(mini).toBeVisible()
	await mini.getByRole('button', { name: 'Pause', exact: true }).click()
	await expect.poll(() => page.evaluate(() => (document.getElementById('nxe-test-audio') as HTMLAudioElement).paused)).toBe(true)
	await mini.getByRole('button', { name: 'Play', exact: true }).click()
	await expect.poll(() => page.evaluate(() => (document.getElementById('nxe-test-audio') as HTMLAudioElement).paused)).toBe(false)

	// Messages from anything but the stage frame are ignored
	await page.evaluate(() => {
		window.dispatchEvent(new MessageEvent('message', { data: { t: 'nxe:stage:close' }, origin: 'https://evil.example', source: window }))
		window.dispatchEvent(new MessageEvent('message', { data: { t: 'nxe:stage:close' }, origin: window.location.origin, source: window }))
	})
	await expect(stage).toBeVisible()

	// The icon of the playing app always opens that app: here it is below the stage
	await frame.locator('#nxe-rail a[href*="/apps/files/"]').click({ force: true })
	await expect(stage).toHaveCount(0)
	await expect(page).toHaveURL(/\/apps\/files\//)
	expect(await page.evaluate(() => (document.getElementById('nxe-test-audio') as HTMLAudioElement).paused)).toBe(false)
})

test('music keeps playing under an app that watches the address (Music, AngularJS)', async ({ userPage: page }) => {
	await page.goto('/apps/music/')
	await page.locator('#nxe-rail').waitFor()
	await page.waitForFunction(() => 'angular' in window || !!document.querySelector('[ng-app]'))
	await startAudio(page)
	const own = page.url()
	await page.locator('#nxe-rail a[href*="/apps/files/"]').click({ force: true })
	const frame = page.frameLocator('#nxe-stage')
	await expect(frame.locator('#nxe-rail')).toBeVisible({ timeout: 30_000 })
	// a digest of AngularJS used to load the whole page anew once the address had changed
	await page.evaluate(() => window.dispatchEvent(new PopStateEvent('popstate')))
	await page.waitForTimeout(3000)
	expect(await page.evaluate(() => (document.getElementById('nxe-test-audio') as HTMLAudioElement | null)?.paused)).toBe(false)
	expect(page.url()).toBe(own)
	// a reload goes to the page that was open on top, not back to the player
	await page.reload()
	await page.waitForURL(/\/apps\/files\//)
	await expect(page.locator('#nxe-stage')).toHaveCount(0)
})

test('a paused player in another tab does not stop the music here', async ({ userPage: page }) => {
	const other = await page.context().newPage()
	await open(other, '/apps/files/')
	await startAudio(other)
	await other.evaluate(() => (document.getElementById('nxe-test-audio') as HTMLAudioElement).pause())
	await page.goto('/apps/music/')
	await page.locator('#nxe-rail').waitFor()
	await startAudio(page)
	// the other tab reports its paused player every five seconds; here right before the click
	await other.evaluate(() => document.getElementById('nxe-test-audio')!.dispatchEvent(new Event('pause')))
	await page.waitForTimeout(150)
	await page.locator('#nxe-rail a[href*="/apps/dashboard/"]').click({ force: true })
	await expect(page.frameLocator('#nxe-stage').locator('#nxe-rail')).toBeVisible({ timeout: 30_000 })
	expect(await page.evaluate(() => (document.getElementById('nxe-test-audio') as HTMLAudioElement | null)?.paused)).toBe(false)
	await other.close()
})

test('phone: a strip above the bar controls the playback, ends it and gives its place back', async ({ userPage: page }) => {
	await page.setViewportSize({ width: 412, height: 860 })
	await open(page, '/apps/files/')
	await startAudio(page)
	const paused = () => page.evaluate(() => (document.getElementById('nxe-test-audio') as HTMLAudioElement).paused)
	await page.locator('#nxe-rail a[href*="/apps/dashboard/"]').click()
	const frame = page.frameLocator('#nxe-stage')
	const strip = frame.locator('.nxe-player--strip')
	await expect(strip).toBeVisible()
	const [s, content, bar] = [await strip.boundingBox(), await frame.locator('#content, #content-vue').first().boundingBox(), await frame.locator('#header').boundingBox()]
	expect(content!.y + content!.height).toBeLessThanOrEqual(s!.y)
	expect(s!.y + s!.height).toBeLessThanOrEqual(bar!.y)
	await strip.getByRole('button', { name: 'Pause', exact: true }).click()
	await expect.poll(paused).toBe(true)
	await strip.getByRole('button', { name: 'Play', exact: true }).click()
	await expect.poll(paused).toBe(false)
	await strip.getByRole('button', { name: 'End playback' }).click()
	await expect(strip).toHaveCount(0)
	await expect.poll(paused).toBe(true)
	// nothing plays: the next app is a normal page again
	await frame.locator('#nxe-rail a[href*="/apps/photos/"]').click()
	await page.waitForURL(/\/apps\/photos/)
	await expect(page.locator('#nxe-stage')).toHaveCount(0)
})

test('the player of an app is known from its start, with previous and next', async ({ userPage: page }) => {
	await page.addInitScript(() => {
		// whoever registers media keys must already find our listener
		const w = window as unknown as { early: boolean[] }
		w.early = []
		const set = MediaSession.prototype.setActionHandler
		MediaSession.prototype.setActionHandler = function(a, h) {
			w.early.push(Object.hasOwn(this, 'setActionHandler'))
			return set.call(this, a, h)
		}
	})
	await page.goto('/apps/files/')
	await expect.poll(() => page.evaluate(() => (window as unknown as { early: boolean[] }).early.length), { timeout: 30_000 }).toBeGreaterThan(0)
	expect(await page.evaluate(() => (window as unknown as { early: boolean[] }).early)).not.toContain(false)
})
