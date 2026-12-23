// SPDX-FileCopyrightText: 2026 NX Enhancer contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Designs may ask for a lens over the rail (--nxe-lens-zoom). It is ours, the look comes from the
// rules shipped for such designs. In the apps the same rules stay flat: a plain field under the pointer.
import type { Page } from '@playwright/test'

import { readFileSync } from 'node:fs'
import { expect, test } from './fixtures'

const RULES = readFileSync(new URL('../../themes/rules/liquid.css', import.meta.url), 'utf8')
// whatever design is active on the server, these count
const VALUES = ':root, body { --nxe-lens-zoom: 1.4 !important; --nxe-lens-over: 8px !important; --nxs-rail-in: 10px !important; --nxs-r-lens: 99px !important; --nxs-r-btn: 12px !important; --nxs-lens-bg: linear-gradient(#fff 0 0) !important; --nxs-lens-3d: inset 0 0 0 1px #000 !important; --nxs-lens-fall: 0 0 4px #000 !important; --nxs-hover: rgb(1, 2, 3) !important; --nxs-ease: ease !important; }'

/** Puts the design in place, the way a design changed in the settings arrives. */
async function useDesign(page: Page) {
	await page.addStyleTag({ content: VALUES + RULES })
	await page.evaluate(() => window.dispatchEvent(new Event('nxe:theme')))
}
/** Height of the middle of an element in the window. */
function middle(page: Page, selector: string) {
	return page.locator(selector).first().evaluate((e) => {
		const r = e.getBoundingClientRect()
		return Math.round(r.top + r.height / 2)
	})
}

test('a design with a lens gets one; it glides, and the bar works through it', async ({ userPage: page }) => {
	await page.goto('/apps/files/files')
	const active = page.locator('.nxe-rail__item.is-active')
	await active.waitFor()
	await expect(page.locator('.nxe-lens')).toHaveCount(0)

	await useDesign(page)
	const lens = page.locator('.nxe-lens')
	await expect(lens).toBeVisible()
	await expect.poll(() => middle(page, '.nxe-lens')).toBe(await middle(page, '.nxe-rail__item.is-active'))
	const box = (await lens.boundingBox())!
	const item = (await active.boundingBox())!
	expect(box.width, 'reaches beyond the item on both sides').toBeCloseTo(item.width + 16, 0)
	expect(box.x, 'and stays inside the window').toBeGreaterThanOrEqual(0)
	expect(await page.evaluate(([x, y]) => document.elementFromPoint(x!, y!)?.closest('.nxe-rail__item')?.classList.contains('is-active'), [box.x + box.width / 2, box.y + box.height / 2]), 'clicks reach the item below').toBe(true)
	// the icon in the lens is the one below it, larger
	const sizes = await page.evaluate(() => {
		const at = document.querySelector('.nxe-lens')!.getBoundingClientRect()
		const icons = [...document.querySelectorAll('.nxe-lens__i .nxe-icon')].map((e) => e.getBoundingClientRect())
		const seen = icons.filter((r) => Math.abs(r.top + r.height / 2 - at.top - at.height / 2) < 1)
		return [seen.length, Math.round(seen[0]!.width / document.querySelector('.nxe-rail__item .nxe-icon')!.getBoundingClientRect().width * 10)]
	})
	expect(sizes).toEqual([1, 14])

	// to another app: on the way it is somewhere in between
	const others = page.locator('.nxe-rail__list .nxe-rail__item:not(.is-active)')
	const goal = (await others.last().boundingBox())!
	const way = page.evaluate(() => new Promise<number[]>((resolve) => {
		const seen: number[] = []
		const started = performance.now()
		const look = () => {
			const r = document.querySelector('.nxe-lens')!.getBoundingClientRect()
			seen.push(Math.round(r.top + r.height / 2))
			if (performance.now() - started < 1500) {
				requestAnimationFrame(look)
			} else {
				resolve(seen)
			}
		}
		look()
	}))
	await page.mouse.move(goal.x + goal.width / 2, goal.y + goal.height / 2)
	const places = await way
	expect(places.at(-1)).toBe(Math.round(goal.y + goal.height / 2))
	expect(new Set(places).size, 'glides instead of jumping').toBeGreaterThan(3)

	// left alone it goes home
	await page.mouse.move(700, 300)
	await expect.poll(() => middle(page, '.nxe-lens')).toBe(await middle(page, '.nxe-rail__item.is-active'))
	// the keyboard takes it along
	await active.focus()
	await page.keyboard.press('End')
	await expect.poll(() => middle(page, '.nxe-lens')).toBe(await middle(page, '.nxe-rail__all'))
})

test('navigation and account menu stay flat: a plain field, no lens', async ({ userPage: page }) => {
	await page.goto('/apps/files/files')
	const entry = page.locator('#app-navigation-vue .app-navigation-entry, .app-navigation .app-navigation-entry').nth(1)
	await entry.waitFor()
	await useDesign(page)
	const field = (selector: string) => page.locator(selector).first().evaluate((e) => {
		const s = getComputedStyle(e, '::before')
		return [s.opacity, s.backgroundColor, s.backgroundImage, s.boxShadow]
	})
	await entry.hover()
	await expect.poll(() => field('ul.app-navigation-list:hover')).toEqual(['1', 'rgb(1, 2, 3)', 'none', 'none'])
	await page.locator('#user-menu button').first().click()
	const menu = page.locator('.account-menu__list > *')
	await menu.nth(2).hover()
	await expect.poll(() => field('.account-menu__list')).toEqual(['1', 'rgb(1, 2, 3)', 'none', 'none'])
})
