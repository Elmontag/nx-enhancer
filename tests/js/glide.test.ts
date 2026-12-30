/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { HOLD_MS, mountGlide } from '@/shell/features/glide'

function over(id: string, pointerType = 'mouse') {
	const e = new Event('pointerover', { bubbles: true })
	Object.defineProperty(e, 'pointerType', { value: pointerType })
	document.getElementById(id)!.dispatchEvent(e)
}
const at = () => [...document.querySelectorAll('[data-nxe-at]')].map((e) => e.id).join()
const held = () => [...document.querySelectorAll('[data-nxe-held]')].map((e) => e.id).join()

beforeAll(() => {
	vi.useFakeTimers()
	mountGlide()
})
beforeEach(() => {
	vi.advanceTimersByTime(HOLD_MS * 2)
	document.body.innerHTML = '<ul id="l" class="app-navigation-list"><li><div id="a" class="app-navigation-entry"><span id="in">A</span></div></li><li id="cap">Heading</li><li><div id="b" class="app-navigation-entry">B</div></li></ul><ul id="m" class="app-navigation-list"><li><div id="c" class="app-navigation-entry">C</div></li></ul><p id="out"></p>'
})

describe('the mark in app navigations', () => {
	it('follows the pointer, one entry at a time', () => {
		over('in')
		expect([at(), held()]).toEqual(['a', 'l'])
		over('b')
		expect([at(), held()]).toEqual(['b', 'l'])
		over('c')
		expect([at(), held()]).toEqual(['c', 'm'])
	})
	it('stays on headings and outside for a moment, then lets go', () => {
		over('a')
		over('cap')
		vi.advanceTimersByTime(HOLD_MS - 10)
		expect(at()).toBe('a')
		over('b')
		vi.advanceTimersByTime(HOLD_MS * 2)
		expect(at()).toBe('b')
		over('out')
		over('cap')
		vi.advanceTimersByTime(HOLD_MS + 10)
		expect([at(), held()]).toEqual(['', ''])
	})
	it('ignores fingers', () => {
		over('a', 'touch')
		expect(at()).toBe('')
	})
})
