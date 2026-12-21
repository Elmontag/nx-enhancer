import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { barFor, BOTTOM_QUERY, bringsKeyboard, fitApps, MAX_PLACES, TOUCH_SIDE_QUERY, watchTyping } from '@/shell/features/rail/bar'
import { installWay, isIos } from '@/shell/features/rail/install'

describe('where the bar sits', () => {
	it('bottom wins over the side, the desktop rail is the rest', () => {
		expect(barFor(true, false)).toBe('bottom')
		expect(barFor(true, true)).toBe('bottom')
		expect(barFor(false, true)).toBe('side')
		expect(barFor(false, false)).toBe('desktop')
	})

	it('the stylesheet uses the same queries as the script', () => {
		const base = readFileSync('src/shell/styles/_base.scss', 'utf8')
		expect(base).toContain(`$q-bottom: '${BOTTOM_QUERY}'`)
		expect(base).toContain(`$q-touch-side: '${TOUCH_SIDE_QUERY}'`)
	})
})

describe('how many apps the bar shows', () => {
	it('phone upright: four apps and "More" in 374 px', () => {
		expect(fitApps('bottom', 374, 7)).toBe(4)
	})
	it('tablet upright: more apps, never fewer than 72 px each', () => {
		const n = fitApps('bottom', 804, 12)
		expect(n).toBe(MAX_PLACES - 1)
		expect(804 / (n + 1)).toBeGreaterThanOrEqual(72)
	})
	it('on its side the height counts', () => {
		expect(fitApps('side', 300, 9)).toBe(4)
		expect(fitApps('side', 1000, 9)).toBe(MAX_PLACES - 1)
	})
	it('never more than are pinned, never below zero', () => {
		expect(fitApps('bottom', 2000, 2)).toBe(2)
		expect(fitApps('bottom', 0, 5)).toBe(0)
		expect(fitApps('side', 40, 5)).toBe(0)
	})
	it('the desktop rail shows them all', () => {
		expect(fitApps('desktop', 100, 11)).toBe(11)
	})
})

describe('touch keyboard', () => {
	const make = (html: string) => {
		document.body.innerHTML = html
		return document.body.firstElementChild!
	}
	afterEach(() => {
		document.body.innerHTML = ''
		document.documentElement.classList.remove('nxe-typing')
	})

	it('opens for fields to type in', () => {
		expect(bringsKeyboard(make('<input type="text">'))).toBe(true)
		expect(bringsKeyboard(make('<input type="search">'))).toBe(true)
		expect(bringsKeyboard(make('<input>'))).toBe(true)
		expect(bringsKeyboard(make('<textarea></textarea>'))).toBe(true)
		expect(bringsKeyboard(make('<div contenteditable="true"></div>'))).toBe(true)
		expect(bringsKeyboard(make('<div role="textbox"></div>'))).toBe(true)
	})
	it('not for buttons, boxes, read-only or disabled fields', () => {
		expect(bringsKeyboard(make('<input type="checkbox">'))).toBe(false)
		expect(bringsKeyboard(make('<input type="range">'))).toBe(false)
		expect(bringsKeyboard(make('<button>x</button>'))).toBe(false)
		expect(bringsKeyboard(make('<input readonly>'))).toBe(false)
		expect(bringsKeyboard(make('<textarea disabled></textarea>'))).toBe(false)
		expect(bringsKeyboard(null)).toBe(false)
	})
	it('marks the page while a field has the focus', async () => {
		const stop = watchTyping()
		const field = make('<input type="text">') as HTMLInputElement
		field.focus()
		expect(document.documentElement.classList.contains('nxe-typing')).toBe(true)
		field.blur()
		await new Promise((r) => setTimeout(r, 5))
		expect(document.documentElement.classList.contains('nxe-typing')).toBe(false)
		stop()
		field.focus()
		expect(document.documentElement.classList.contains('nxe-typing')).toBe(false)
	})
})

describe('install hint', () => {
	const base = { standalone: false, dismissed: false, prompt: false, ios: false }
	it('the browser\'s own dialog where there is one', () => {
		expect(installWay({ ...base, prompt: true })).toBe('prompt')
	})
	it('the share menu on iOS', () => {
		expect(installWay({ ...base, ios: true })).toBe('ios')
	})
	it('nothing where the browser cannot install', () => {
		expect(installWay(base)).toBeNull()
	})
	it('gone for good once closed, and inside the installed app', () => {
		expect(installWay({ ...base, prompt: true, dismissed: true })).toBeNull()
		expect(installWay({ ...base, ios: true, standalone: true })).toBeNull()
	})
	it('knows iPhones and iPads, also those that call themselves a Mac', () => {
		expect(isIos('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5)).toBe(true)
		expect(isIos('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe(true)
		expect(isIos('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe(false)
		expect(isIos('Mozilla/5.0 (Linux; Android 15)', 5)).toBe(false)
	})
})
