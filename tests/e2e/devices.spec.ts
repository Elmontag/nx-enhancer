/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * Multi-device: phone, tablet, laptop, wide screen; no horizontal overflow,
 * navigation always reachable, no accessibility violations in our own UI.
 */

import AxeBuilder from '@axe-core/playwright'
import { expect, open, test } from './fixtures'

const DEVICES = [
	{ name: 'phone', width: 360, height: 740, touch: true },
	{ name: 'phone-landscape', width: 740, height: 360, touch: true },
	{ name: 'tablet', width: 820, height: 1180, touch: true },
	{ name: 'laptop', width: 1280, height: 800, touch: false },
	{ name: 'wide', width: 2560, height: 1440, touch: false },
]
const PAGES = ['/apps/dashboard/', '/apps/files/', '/settings/user/theming']

for (const d of DEVICES) {
	test.describe(d.name, () => {
		test.use({ viewport: { width: d.width, height: d.height }, hasTouch: d.touch })
		for (const path of PAGES) {
			test(`${path} fits and stays usable`, async ({ as }) => {
				const { page } = await as('user')
				await page.setViewportSize({ width: d.width, height: d.height })
				await open(page, path)
				await page.waitForTimeout(1500)
				const m = await page.evaluate(() => {
					const rail = document.getElementById('nxe-rail')!.getBoundingClientRect()
					const visible = [...document.querySelectorAll<HTMLElement>('#nxe-rail .nxe-rail__item')].filter((x) => x.offsetParent !== null && x.getBoundingClientRect().width > 0)
					return {
						overflow: document.documentElement.scrollWidth - window.innerWidth,
						rail: { x: rail.x, y: rail.y, w: rail.width, h: rail.height },
						items: visible.length,
						minTarget: Math.min(...visible.map((x) => Math.min(x.getBoundingClientRect().width, x.getBoundingClientRect().height))),
						// every rail item that is shown is really on top (nothing covers it) and inside the screen;
						// items scrolled out of a long rail are fine, the rail scrolls
						inView: visible.every((x) => {
							const r = x.getBoundingClientRect()
							// the bottom bar lays its list out flat (display: contents); then the bar is the box
							const list = x.closest('.nxe-rail__list')
							const box = (list && getComputedStyle(list).display !== 'contents' ? list : x.closest('.header-end, .nxe-rail')!).getBoundingClientRect()
							const cy = Math.min(Math.max(r.top + r.height / 2, box.top + 1), box.bottom - 1)
							if (r.bottom < box.top || r.top > box.bottom) {
								return true
							}
							const hit = document.elementFromPoint(r.left + r.width / 2, cy)
							return r.left >= 0 && r.right <= window.innerWidth + 1 && !!hit && (x === hit || x.contains(hit))
						}),
						// "all apps" on the desktop, "More" on phones and tablets
						allApps: (() => { const b = document.querySelector('.nxe-rail__all, .nxe-rail__more')!.getBoundingClientRect(); return b.width > 0 && b.top >= 0 && b.bottom <= window.innerHeight && b.right <= window.innerWidth })(),
					}
				})
				expect(m.overflow, 'no horizontal scrolling').toBeLessThanOrEqual(1)
				expect(m.items, 'apps reachable').toBeGreaterThanOrEqual(3)
				expect(m.inView, 'rail items visible and not covered').toBe(true)
				expect(m.allApps, '"all apps" always reachable').toBe(true)
				expect(m.minTarget, 'touch target size').toBeGreaterThanOrEqual(d.touch ? 40 : 32)
				// upright touch screens and narrow windows: at the bottom; touch screens on their side: at the side
				if (d.width <= 640 || (d.touch && d.height > d.width)) {
					expect(m.rail.y + m.rail.h, 'bar at the bottom').toBeGreaterThan(d.height - 16)
				} else {
					expect(m.rail.x, 'rail at the side').toBeLessThan(8)
				}
				const axe = await new AxeBuilder({ page }).include('#nxe-rail').include('.nxe-hero').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).disableRules(['color-contrast']).analyze()
				expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])
			})
		}

		test('palette fits the screen', async ({ as }) => {
			const { page } = await as('user')
			await page.setViewportSize({ width: d.width, height: d.height })
			await open(page, '/apps/files/')
			if (d.touch) {
				await page.locator('.nxe-rail__more').click()
				await page.locator('.nxe-sheet__search').click()
			} else {
				await page.locator('.nxe-rail__all').click({ force: true })
			}
			const box = await page.locator('dialog#nxe-palette').boundingBox()
			expect(box!.x).toBeGreaterThanOrEqual(0)
			expect(box!.x + box!.width).toBeLessThanOrEqual(d.width + 1)
			expect(box!.y + box!.height).toBeLessThanOrEqual(d.height + 1)
			const axe = await new AxeBuilder({ page }).include('#nxe-palette').withTags(['wcag2a', 'wcag2aa']).analyze()
			expect(axe.violations.map((v) => v.id)).toEqual([])
		})
	})
}

// Every app brings its own version of the navigation component, and the class for "closed" differs between them
test.describe('phone navigation', () => {
	for (const app of ['calendar', 'contacts', 'tasks', 'notes', 'files', 'deck', 'spreed', 'photos']) {
		test(`${app}: closed is out of sight, open is a drawer`, async ({ userPage: page, instance }) => {
			// Deck 1.19 reads its initial state the way Nextcloud 36 removed and does not load there at all,
			// with or without NX Enhancer; drop this once Deck supports 36
			test.skip(instance === 'nc36' && app === 'deck', 'Deck does not load on Nextcloud 36 yet')
			await page.setViewportSize({ width: 420, height: 840 })
			// without /index.php: the router of Contacts stays empty with it
			await page.goto(`/apps/${app}/`)
			await page.locator('#nxe-rail').waitFor()
			const nav = page.locator(':is(#content, #content-vue) .app-navigation').first()
			await nav.waitFor({ state: 'attached' })
			const overlay = page.locator('.app-sidebar .app-sidebar__close, .app-calendar .app-sidebar button[aria-label*="lose"]').first()
			if (await overlay.isVisible().catch(() => false)) {
				await overlay.click()
			}
			// how much of the navigation can be seen inside the frame, and whether the page is dimmed
			const look = () => nav.evaluate((e) => {
				const frame = e.closest('#content, #content-vue')!.getBoundingClientRect()
				const r = e.getBoundingClientRect()
				const s = getComputedStyle(e)
				const gone = s.visibility === 'hidden' || s.display === 'none'
				return { seen: gone ? 0 : Math.round(Math.max(0, Math.min(r.right, frame.right) - Math.max(r.left, frame.left))), dimmed: !gone && s.boxShadow.includes('0.45') }
			})
			const toggle = page.locator('.app-navigation-toggle').first()
			if ((await look()).seen > 100) {
				await toggle.click()
			}
			await expect.poll(look).toEqual({ seen: 0, dimmed: false })
			await toggle.click()
			await expect.poll(async () => (await look()).seen).toBeGreaterThan(250)
			expect((await look()).dimmed).toBe(true)
			await toggle.click()
			await expect.poll(look).toEqual({ seen: 0, dimmed: false })
		})
	}
})

// Files pins "New" to the corner of the window on phones, where the app bar is
test.describe('"New" in Files on a phone', () => {
	for (const strip of [false, true]) {
		test(`can be reached above the bar${strip ? ' and the mini player' : ''}`, async ({ userPage: page }) => {
			await page.setViewportSize({ width: 390, height: 844 })
			await page.goto('/apps/files/files')
			await page.locator('#nxe-rail').waitFor()
			await page.locator('.files-list__row').first().waitFor()
			if (strip) {
				await page.evaluate(() => document.documentElement.classList.add('nxe-has-strip'))
			}
			const button = page.locator('.files-list__header-upload-button--narrow .action-item__menutoggle')
			await button.waitFor()
			const box = (await button.boundingBox())!
			const bar = (await page.locator('#header').boundingBox())!
			expect(box.width).toBeGreaterThanOrEqual(48)
			expect(box.height).toBeGreaterThanOrEqual(48)
			expect(bar.y - (box.y + box.height)).toBeGreaterThanOrEqual(strip ? 76 : 12)

			// the last row can be scrolled clear of it
			await expect.poll(async () => {
				// again each time: Files rebuilds its list after the frame got smaller
				await page.locator('.files-list').evaluate((e) => e.scrollTo(0, e.scrollHeight))
				const rows = await page.locator('.files-list__row').all()
				const last = await rows.at(-1)!.boundingBox()
				return last ? last.y + last.height : Infinity
			}).toBeLessThanOrEqual(box.y)

			// a real click: fails when anything lies above the button
			await button.click()
			const entry = page.getByRole('menuitem', { name: /New folder|Neuer Ordner/ })
			await expect(entry).toBeVisible()
			const last = (await page.getByRole('menuitem').last().boundingBox())!
			expect(last.y + last.height).toBeLessThanOrEqual(bar.y)
		})
	}
})
