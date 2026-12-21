/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

// Takes the pictures for the App Store. Only ever from a throwaway instance with
// invented data, never from a cloud that real people use:
// - a fresh nextcloud:35-apache container (SQLite) on 127.0.0.1:8852, theming
//   name "Example Cloud", the apps Calendar, Tasks, Notes, Deck, Contacts, Music
//   and Talk, NX Enhancer copied in from this repository
// - an account "alex" ("Alex Example", in the admin group, en_GB, Europe/Berlin)
//   with events on the day of the pictures, tasks in a list "Home" and three notes
// - events marked TRANSP:TRANSPARENT, or the server sets the status to "Busy"
//   whenever an event runs at the real time of day
// - modification times of the files set to a few days earlier, or Files shows
//   "in 11 hours" against the clock the browser is given here
//
//   BASE=http://127.0.0.1:8852 PW=… OUT=docs/screenshots/ DAY=2026-12-21 \
//   [ONLY=1,5] node tools/screenshots/shots.mjs
import { chromium } from '@playwright/test'
import process from 'node:process'

const OUT = process.env.OUT ?? 'docs/screenshots/'
const DAY = process.env.DAY ?? new Date().toISOString().slice(0, 10)
const only = (process.env.ONLY ?? '').split(',').filter(Boolean)

/**
 * @param {string} n number of the picture
 * @return {boolean} whether to take it in this run
 */
function want(n) {
	return !only.length || only.includes(n)
}

const browser = await chromium.launch()

/**
 * Signs in as the demo account in a new browser context.
 *
 * @param {object} options context options on top of the desktop defaults
 * @return {Promise<import('@playwright/test').Page>}
 */
async function signIn(options = {}) {
	const context = await browser.newContext({
		viewport: { width: 1440, height: 900 },
		baseURL: process.env.BASE ?? 'http://127.0.0.1:8852',
		locale: 'en-GB',
		timezoneId: 'Europe/Berlin',
		...options,
	})
	const page = await context.newPage()
	await page.goto('/login')
	await page.fill('#user', 'alex')
	await page.fill('#password', process.env.PW)
	await page.press('#password', 'Enter')
	await page.waitForURL(/apps\//)
	await page.waitForTimeout(1500)
	// 20 minutes before the first event of the day
	await page.clock.install({ time: new Date(`${DAY}T08:40:00+01:00`) })
	return page
}

/**
 * Opens the dashboard and waits until its widgets have loaded.
 *
 * @param {import('@playwright/test').Page} page signed-in page
 */
async function dashboard(page) {
	await page.goto('/index.php/apps/dashboard/')
	await page.waitForTimeout(6500)
	await page.mouse.move(700, 3)
}

let page = await signIn()
if (want('1')) {
	await dashboard(page)
	await page.screenshot({ path: OUT + '1-start-page.png' })
}
if (want('2')) {
	await dashboard(page)
	await page.locator('.nxe-hero__more > button').click()
	await page.getByRole('menuitem', { name: 'Customize widgets' }).click()
	await page.waitForTimeout(1500)
	await page.screenshot({ path: OUT + '2-customize.png' })
	await page.keyboard.press('Escape')
}
if (want('3')) {
	await page.goto('/index.php/apps/files/')
	await page.waitForTimeout(4000)
	await page.keyboard.press('Control+k')
	await page.waitForTimeout(500)
	await page.keyboard.type('Dentist tomorrow 10am')
	await page.waitForTimeout(2500)
	await page.screenshot({ path: OUT + '3-palette.png' })
	await page.keyboard.press('Escape')
}
if (want('8')) {
	await page.goto('/index.php/settings/admin/nxenhancer')
	await page.waitForTimeout(3500)
	await page.mouse.move(700, 3)
	await page.screenshot({ path: OUT + '8-administration.png' })
}
if (want('4')) {
	page = await signIn({ colorScheme: 'dark' })
	await dashboard(page)
	await page.screenshot({ path: OUT + '4-dark.png' })
}
if (want('5') || want('6')) {
	page = await signIn({ viewport: { width: 412, height: 892 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
	await dashboard(page)
	if (want('5')) {
		await page.screenshot({ path: OUT + '5-phone.png' })
	}
	if (want('6')) {
		// what Chromium sends once the cloud can be installed; the hint then offers its own button
		await page.evaluate(() => {
			const event = new Event('beforeinstallprompt', { cancelable: true })
			Object.assign(event, { prompt: async () => {}, userChoice: new Promise(() => {}) })
			window.dispatchEvent(event)
		})
		await page.locator('.nxe-rail__more').click()
		await page.waitForTimeout(800)
		await page.screenshot({ path: OUT + '6-phone-more.png' })
	}
}
if (want('7')) {
	page = await signIn({ viewport: { width: 1180, height: 820 }, hasTouch: true })
	await dashboard(page)
	await page.screenshot({ path: OUT + '7-tablet.png' })
}
await browser.close()
