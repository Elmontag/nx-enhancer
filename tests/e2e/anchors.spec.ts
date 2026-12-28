// SPDX-FileCopyrightText: 2026 NX Enhancer contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Designs may take the seam between navigation and content and the lines of lists away. They hold on
// to a few class names of Nextcloud and its apps. A release that renames one breaks nothing (the place
// then looks as Nextcloud made it), but we want to know: this is the contract, checked in the real apps.
import type { Page } from '@playwright/test'

import { readFileSync } from 'node:fs'
import { expect, test } from './fixtures'

const CSS = readFileSync(new URL('../../themes/rules/open.css', import.meta.url), 'utf8')

/** What each app has to offer besides the content area they all share (NcAppContent). `rows` only when it has data. */
const APPS: Record<string, { anchors: string[], rows?: string }> = {
	files: { anchors: ['.files-list__thead', '.files-list__row-head'], rows: '.files-list__row' },
	calendar: { anchors: ['.fc .fc-scrollgrid', '.fc .fc-col-header-cell'] },
	contacts: { anchors: ['.app-content-list'] },
	tasks: { anchors: [], rows: '.task-item__body' },
	mail: { anchors: [], rows: '.app-content-list .list-item' },
	notes: { anchors: [] },
	deck: { anchors: [] },
	activity: { anchors: [] },
}

/** Upright lines in the frame, at least half as high as it, that can be seen: seams. */
function seams(page: Page) {
	return page.evaluate(() => {
		const frame = document.querySelector('body > #content, body > #content-vue')!
		const half = frame.getBoundingClientRect().height / 2
		const seen = (color: string) => !/(, 0\)|\/ 0\)|^transparent)$/.test(color)
		return [...frame.querySelectorAll('*')].filter((e) => {
			// the lines between the days of a calendar are wanted
			if (e.getBoundingClientRect().height < half || e.closest('.fc')) {
				return false
			}
			const s = getComputedStyle(e)
			return (parseFloat(s.borderLeftWidth) > 0 && s.borderLeftStyle !== 'none' && seen(s.borderLeftColor))
				|| (parseFloat(s.borderRightWidth) > 0 && s.borderRightStyle !== 'none' && seen(s.borderRightColor))
		}).map((e) => e.tagName.toLowerCase() + '.' + [...e.classList].join('.'))
	})
}

/** Place and size of what the rules touch. */
function boxes(page: Page, selectors: string[]) {
	return page.evaluate((list) => list.map((s) => {
		const r = document.querySelector(s)?.getBoundingClientRect()
		return r ? [s, r.x, r.y, r.width, r.height].join(' ') : s + ' missing'
	}), selectors)
}

for (const [app, { anchors, rows }] of Object.entries(APPS)) {
	test(`open surfaces hold on to what ${app} still has`, async ({ userPage: page }) => {
		const response = await page.goto(`/apps/${app}/`)
		test.skip(!response || response.status() >= 400, `${app} is not installed`)
		const content = page.locator('body > :is(#content, #content-vue) .app-content').first()
		await content.waitFor()
		for (const a of anchors) {
			await expect(page.locator(a).first(), a).toBeAttached({ timeout: 20_000 })
		}
		const found = rows ? await page.locator(rows).first().waitFor({ timeout: 10_000 }).then(() => true, () => false) : false
		if (app === 'files') {
			expect(found, 'the test account has files').toBe(true)
		}
		await page.waitForTimeout(500) // apps still move things while they fill

		const touched = ['.app-content', ...anchors, ...(found ? [rows!] : [])]
		const before = await boxes(page, touched)
		await page.addStyleTag({ content: ':root { --nxs-panel: rgba(255, 255, 255, .5); --nxs-frame: rgba(255, 255, 255, .5); --nxs-line: rgba(0, 0, 0, .1); --nxs-hover: rgba(0, 0, 0, .04); --nxs-r-btn: 10px }\n' + CSS })
		expect(await boxes(page, touched), 'the rules must not move anything').toEqual(before)
		expect(await seams(page), 'a seam the rules do not know').toEqual([])
		// one fine line stays between the navigation and the content; it is painted, so it takes no room
		const nav = page.locator('#app-navigation, .app-navigation').first()
		if (await nav.count()) {
			expect(await nav.evaluate((e) => [getComputedStyle(e).backgroundSize, getComputedStyle(e).borderInlineEndWidth]), 'the fine line').toEqual(['1px 100%, auto', '0px'])
		}

		if (app === 'files') {
			// the head turns into a toolbar: its box has to stand in line with those of the rows, clear of the rounding
			await page.locator('.files-list__row .files-list__row-checkbox').first().click()
			const x = (selector: string) => page.locator(selector).first().evaluate((e) => Math.round(e.getBoundingClientRect().x))
			await expect.poll(() => x('.files-list__row-head--selected .checkbox-content__icon')).toBe(await x('.files-list__row .checkbox-content__icon'))
		}
		if (app === 'calendar') {
			// all its lines take the border colour of Nextcloud
			await page.addStyleTag({ content: '.fc { --color-border: rgb(1, 2, 3) !important }' })
			expect(await page.locator('.fc-day:not(.fc-day-other, .fc-col-header-cell)').first().evaluate((e) => getComputedStyle(e).borderTopColor)).toBe('rgb(1, 2, 3)')
		}
	})
}

// The calendar rules of every design hold on to class names of FullCalendar, the library behind the calendar
// app. Each of them has to match something, and a click must still mean the time it is on.
test('the calendar rules find what they paint, and clicks keep their time', async ({ userPage: page }) => {
	const base = readFileSync(new URL('../../themes/rules/base.css', import.meta.url), 'utf8')
	const rules = base.match(/^\.fc .*\}$/gm)!
	const names = [...new Set(rules.flatMap((r) => r.split('{')[0]!.match(/\.fc[\w-]*/g)!))]
		// only there with events on the shown days
		.filter((n) => !/event/.test(n))
	const missing = new Set(names)
	for (const view of ['dayGridMonth', 'timeGridWeek', 'timeGridDay', 'multiMonthYear']) {
		const response = await page.goto(`/apps/calendar/${view}/2027-02-10`)
		test.skip(!response || response.status() >= 400, 'calendar is not installed')
		await page.locator('.fc .fc-day').first().waitFor({ timeout: 20_000 })
		// today is somewhere else: look there as well
		for (const day of ['2027-02-10', 'now']) {
			if (day === 'now') {
				await page.goto(`/apps/calendar/${view}/now`)
				await page.locator('.fc .fc-day-today').first().waitFor({ timeout: 20_000 })
			}
			for (const n of await page.evaluate((list) => list.filter((n) => document.querySelector(n)), [...missing])) {
				missing.delete(n)
			}
		}
	}
	expect([...missing], 'renamed by the calendar?').toEqual([])

	await page.goto('/apps/calendar/timeGridWeek/2027-02-10')
	const lane = page.locator('.fc-timegrid-slot-lane[data-time="12:00:00"]')
	await lane.waitFor({ timeout: 20_000 })
	await page.addStyleTag({ content: ':root { --nxs-line: rgba(0, 0, 0, .1); --nxs-r-btn: 10px; --theme-dot: red }\n' + rules.join('\n') })
	await page.waitForTimeout(500)
	await lane.scrollIntoViewIfNeeded()
	const day = (await page.locator('.fc-timegrid-col[data-date="2027-02-11"]').boundingBox())!
	const slot = (await lane.boundingBox())!
	await page.mouse.click(day.x + day.width / 2, slot.y + 4)
	await page.waitForURL(/\/new\//)
	const start = Number(/\/new\/[^/]+\/\d\/(\d+)/.exec(page.url())![1])
	expect(new Date(start * 1000).toISOString()).toBe('2027-02-11T11:00:00.000Z') // noon in Berlin
})
