/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * Continuous playback, generic: any app that plays an <audio>/<video> element.
 * The test plays a generated WAV from the user's own files inside the Files app.
 */

import { startAudio, tonePlays } from './audio'
import { password, USERS } from './env'
import { expect, open, test } from './fixtures'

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

test('one playback at a time: what starts on the stage or in another tab pauses the rest', async ({ userPage: page }) => {
	await page.goto('/apps/music/')
	await page.locator('#nxe-rail').waitFor()
	await startAudio(page)
	await page.locator('#nxe-rail a[href*="/apps/files/"]').click({ force: true })
	await expect(page.frameLocator('#nxe-stage').locator('#nxe-rail')).toBeVisible({ timeout: 30_000 })
	const stage = page.frames().find((f) => f.name().startsWith('nxe-stage:'))!
	// Files plays something of its own on the stage: the music below pauses, the new one plays
	await startAudio(stage)
	await expect.poll(() => tonePlays(page)).toBe(false)
	expect(await tonePlays(stage)).toBe(true)
	// the mini player on the stage page is for what plays, not for the paused page below
	await expect(page.frameLocator('#nxe-stage').locator('.nxe-rail__player')).toHaveCount(0)

	// another tab starts: the stage pauses
	const other = await page.context().newPage()
	await open(other, '/apps/files/')
	await startAudio(other)
	await expect.poll(() => tonePlays(stage)).toBe(false)
	expect(await tonePlays(other)).toBe(true)
	await other.close()
})

test('what took over on the stage keeps playing when the stage moves on, and the way back finds it', async ({ userPage: page }) => {
	await page.goto('/apps/music/')
	await page.locator('#nxe-rail').waitFor()
	await startAudio(page)
	await page.locator('#nxe-rail a[href*="/apps/files/"]').click({ force: true })
	const stage = page.frameLocator('#nxe-stage')
	await expect(stage.locator('#nxe-rail')).toBeVisible({ timeout: 30_000 })
	const files = page.frames().find((f) => f.name().startsWith('nxe-stage:'))!
	await startAudio(files)
	await expect.poll(() => tonePlays(page)).toBe(false)

	// on to another app: Files stays loaded behind it and goes on playing, the music below stays paused
	await stage.locator('#nxe-rail a[href*="/apps/dashboard/"]').click({ force: true })
	await expect(stage.locator('#app-dashboard')).toBeVisible({ timeout: 30_000 })
	expect(await tonePlays(files)).toBe(true)
	expect(await tonePlays(page)).toBe(false)
	// the mini player there is the one of Files
	await expect(stage.locator('.nxe-rail__player')).toHaveCount(1)

	// back to Files: the playing page shows again, nothing loaded anew
	await stage.locator('#nxe-rail a[href*="/apps/files/"]').click({ force: true })
	await expect(page.locator('#nxe-stage-kept')).toHaveCount(0)
	await expect(page.locator('iframe[name^="nxe-stage:"]')).toHaveCount(1)
	expect(await tonePlays(files)).toBe(true)
	await expect(stage.locator('#nxe-test-audio')).toHaveCount(1)
})

test('logging out on the stage ends the playback in every tab', async ({ browser, baseURL }) => {
	// a session of its own: logging out ends only this one, not the one of the other tests
	const ctx = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } })
	const page = await ctx.newPage()
	await page.goto('/login')
	await page.fill('#user', USERS.user)
	await page.fill('#password', password('user'))
	await page.press('#password', 'Enter')
	await page.waitForURL(/\/apps\//, { timeout: 60_000 })
	await open(page, '/apps/files/')
	await startAudio(page)
	await page.locator('#nxe-rail a[href*="/apps/dashboard/"]').click({ force: true })
	const frame = page.frameLocator('#nxe-stage')
	await expect(frame.locator('#nxe-rail')).toBeVisible({ timeout: 30_000 })
	// meanwhile another tab plays
	const other = await ctx.newPage()
	await open(other, '/apps/files/')
	await startAudio(other)
	// the account menu of the page on the stage
	await frame.locator('#user-menu button, #user-menu .header-menu__trigger, #settings .menutoggle').first().click()
	await frame.locator('a[href*="/logout"]').first().click()

	// the whole tab went to the login, not only the stage frame
	await page.waitForURL(/\/login/, { timeout: 30_000 })
	await expect(page.locator('#nxe-stage')).toHaveCount(0)
	expect(await tonePlays(page)).toBe(null)
	// the other tab stopped as well (Nextcloud may also have reloaded it: then it has no player)
	await expect.poll(() => tonePlays(other).catch(() => null)).not.toBe(true)
	await ctx.close()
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
	// any other app the bar shows: which ones fit on it depends on the apps installed
	const next = frame.locator('#nxe-rail a.nxe-rail__item:visible:not([href*="/apps/dashboard/"]):not([href*="/apps/files/"])').first()
	const href = (await next.getAttribute('href'))!
	await next.click()
	await page.waitForURL(href)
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
