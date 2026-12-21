/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * The rule that fits an app's pinned main area to the content frame: the same geometry
 * always gives the same answer, whatever the app is.
 */

import { afterEach, describe, expect, it } from 'vitest'
import { FIT_ATTR, fitIn, needsFit } from '../../src/shell/features/frameFit'

// desktop frame (1440 × 900 window, rail 64, gap 8) and phone frame (400 × 840, bar 60 + 16)
const desk = { left: 64, top: 8, width: 1368, height: 884 }
const phone = { left: 8, top: 8, width: 384, height: 764 }

describe('needsFit', () => {
	it('area sized from the window with a fixed header height: empty band below (ONLYOFFICE, 50 px)', () => {
		expect(needsFit({ left: 64, top: 8, width: 1368, height: 900 - 50 }, desk)).toBe(true)
	})

	it('area taller than the frame: runs under the phone bar', () => {
		expect(needsFit({ left: 8, top: 8, width: 384, height: 840 - 8 }, phone)).toBe(true)
	})

	it('area starting above the frame (negative margin) is fitted as well', () => {
		expect(needsFit({ left: 64, top: -42, width: 1368, height: 900 }, desk)).toBe(true)
	})

	it('area that fits already stays untouched, within a pixel of rounding', () => {
		expect(needsFit(desk, desk)).toBe(false)
		expect(needsFit({ left: 64.5, top: 8.4, width: 1367.6, height: 884.5 }, desk)).toBe(false)
	})

	it('toolbars and headers, less than half the frame, stay as they are', () => {
		expect(needsFit({ left: 64, top: 8, width: 1368, height: 50 }, desk)).toBe(false)
		expect(needsFit({ left: 64, top: 8, width: 1368, height: 441 }, desk)).toBe(false)
		expect(needsFit({ left: 64, top: 8, width: 1368, height: 442 }, desk)).toBe(true)
	})

	it('sidebars, drawers and centred panels, narrower than the frame, stay as they are', () => {
		expect(needsFit({ left: 1032, top: 8, width: 400, height: 850 }, desk)).toBe(false)
		expect(needsFit({ left: 64, top: 8, width: 300, height: 850 }, desk)).toBe(false)
		expect(needsFit({ left: 100, top: 8, width: 1332, height: 850 }, desk)).toBe(false)
	})

	it('areas in the lower part (bottom bars, panels) stay as they are', () => {
		expect(needsFit({ left: 64, top: 500, width: 1368, height: 392 }, desk)).toBe(false)
		expect(needsFit({ left: 64, top: 300, width: 1368, height: 592 }, desk)).toBe(false)
	})

	it('hidden elements and a collapsed frame are never fitted', () => {
		expect(needsFit({ left: 64, top: 8, width: 0, height: 0 }, desk)).toBe(false)
		expect(needsFit({ left: 64, top: 8, width: 1368, height: 850 }, { ...desk, height: 0 })).toBe(false)
	})

	it('is deterministic: the same boxes always give the same answer', () => {
		const el = { left: 64, top: 8, width: 1368, height: 850 }
		const answers = new Set(Array.from({ length: 20 }, () => needsFit({ ...el }, { ...desk })))
		expect([...answers]).toEqual([true])
	})
})

describe('fitIn', () => {
	afterEach(() => { document.body.innerHTML = '' })

	/** a frame and a pinned child with given boxes (happy-dom has no layout) */
	function scene(child: { left: number, top: number, width: number, height: number }, position = 'fixed') {
		document.body.innerHTML = '<div id="content"><div id="app"><div class="editor"></div></div></div>'
		const frame = document.getElementById('content')!
		const el = frame.querySelector<HTMLElement>('.editor')!
		el.style.position = position
		const rect = (b: typeof child) => () => ({ x: b.left, y: b.top, left: b.left, top: b.top, width: b.width, height: b.height, right: b.left + b.width, bottom: b.top + b.height, toJSON() {} }) as DOMRect
		frame.getBoundingClientRect = rect(desk)
		Object.defineProperty(frame, 'clientWidth', { value: desk.width })
		Object.defineProperty(frame, 'clientHeight', { value: desk.height })
		el.getBoundingClientRect = rect(child)
		return { frame, el }
	}

	it('marks a pinned area the rule picks', () => {
		const { frame, el } = scene({ left: 64, top: 8, width: 1368, height: 850 })
		fitIn([frame])
		expect(el.hasAttribute(FIT_ATTR)).toBe(true)
	})

	it('leaves elements in the normal flow alone, whatever their size', () => {
		const { frame, el } = scene({ left: 64, top: 8, width: 1368, height: 850 }, 'static')
		fitIn([frame])
		expect(el.hasAttribute(FIT_ATTR)).toBe(false)
	})

	it('takes the mark away once the element is no longer pinned', () => {
		const { frame, el } = scene({ left: 64, top: 8, width: 1368, height: 850 })
		fitIn([frame])
		el.style.position = 'static'
		fitIn([frame])
		expect(el.hasAttribute(FIT_ATTR)).toBe(false)
	})

	it('never touches anything outside the frame', () => {
		const { el } = scene({ left: 64, top: 8, width: 1368, height: 850 })
		const outside = document.createElement('div')
		outside.style.position = 'fixed'
		outside.getBoundingClientRect = el.getBoundingClientRect
		document.body.appendChild(outside)
		fitIn([outside])
		expect(outside.hasAttribute(FIT_ATTR)).toBe(false)
	})
})
