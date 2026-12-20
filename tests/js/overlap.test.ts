/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * The geometry behind the E2E check "nothing of an app lies under the rail" (issue #5).
 */

import type { Box, Scene } from '../e2e/overlap'

import { describe, expect, it } from 'vitest'
import { candidates, inside, intersect, large, MIN_OVERLAP } from '../e2e/overlap'

const box = (el: string, x: number, y: number, w: number, h: number, inFrame = true): Box => ({ el, kind: 'fixed', inFrame, x, y, w, h })
// desktop: rail on the left, frame with an 8 px gap
const desktop = (boxes: Box[]): Scene => ({ vw: 1440, vh: 900, rail: { x: 0, y: 0, w: 64, h: 900 }, frame: { x: 64, y: 8, w: 1368, h: 884 }, boxes })
// phone: bar at the bottom
const phone = (boxes: Box[]): Scene => ({ vw: 400, vh: 840, rail: { x: 0, y: 780, w: 400, h: 60 }, frame: { x: 8, y: 8, w: 384, h: 764 }, boxes })

describe('intersect', () => {
	it('gives the shared area', () => {
		expect(intersect({ x: 0, y: 0, w: 64, h: 900 }, { x: 0, y: 8, w: 1440, h: 892 })).toEqual({ x: 0, y: 8, w: 64, h: 892 })
	})
	it('is empty for boxes that only touch or are apart', () => {
		expect(intersect({ x: 0, y: 0, w: 64, h: 900 }, { x: 64, y: 8, w: 100, h: 100 })).toBeNull()
		expect(intersect({ x: 0, y: 0, w: 10, h: 10 }, { x: 20, y: 20, w: 10, h: 10 })).toBeNull()
	})
})

describe('large', () => {
	it('an editor or a bar over the whole width counts, a tooltip does not', () => {
		expect(large({ x: 0, y: 0, w: 1440, h: 892 }, 1440, 900)).toBe(true)
		expect(large({ x: 0, y: 840, w: 1440, h: 60 }, 1440, 900)).toBe(true)
		expect(large({ x: 0, y: 0, w: 50, h: 874 }, 1440, 900)).toBe(true)
		expect(large({ x: 10, y: 10, w: 200, h: 40 }, 1440, 900)).toBe(false)
	})
})

describe('candidates', () => {
	it('issue #5: an editor pinned to the window at x=0 shares an area with the rail', () => {
		const editor = box('iframe', 0, 8, 1440, 892)
		const found = candidates(desktop([editor]))
		expect(found).toHaveLength(1)
		const [hit] = found
		expect(hit!.box).toBe(editor)
		// the hit point lies in the rail, where the rail's icons cover the editor's side panel
		expect(hit!.x).toBeLessThan(64)
		expect(hit!.y).toBeGreaterThan(8)
	})

	it('the same editor fitted into the frame is no candidate', () => {
		expect(candidates(desktop([box('iframe', 64, 8, 1368, 884)]))).toEqual([])
	})

	it('touching the rail by less than a few pixels is rounding, not covering', () => {
		expect(candidates(desktop([box('div', 64 - MIN_OVERLAP + 1, 8, 1000, 800)]))).toEqual([])
		expect(candidates(desktop([box('div', 64 - MIN_OVERLAP, 8, 1000, 800)]))).toHaveLength(1)
	})

	it('small things near the rail (menus, tooltips) are left alone', () => {
		expect(candidates(desktop([box('menu', 20, 100, 200, 120)]))).toEqual([])
	})

	it('on phones the bar at the bottom is the rail', () => {
		// a full-height area pinned to the window runs under the bar
		expect(candidates(phone([box('iframe', 0, 0, 400, 840)]))).toHaveLength(1)
		// fitted into the frame it ends above the bar
		expect(candidates(phone([box('iframe', 8, 8, 384, 764)]))).toEqual([])
		// a closed drawer slid out to the left is out of sight, not under the bar
		expect(candidates(phone([box('nav', -292, 8, 300, 764)]))).toEqual([])
	})

	it('an overlay over the whole window is a candidate: the hit test decides who is on top', () => {
		// the viewer (Collabora, images) covers the rail on purpose; underRail() drops it
		// because the hit point belongs to the overlay, not to the rail
		expect(candidates(desktop([box('div#viewer', 0, 0, 1440, 900, false)]))).toHaveLength(1)
	})
})

describe('inside', () => {
	const frame = { x: 64, y: 8, w: 1368, h: 884 }
	it('the frame itself and anything within it', () => {
		expect(inside(frame, frame)).toBe(true)
		expect(inside({ x: 100, y: 100, w: 50, h: 50 }, frame)).toBe(true)
		// sub-pixel rounding of the browser
		expect(inside({ x: 63.5, y: 7.6, w: 1369, h: 884.6 }, frame)).toBe(true)
	})
	it('not what reaches out of it', () => {
		expect(inside({ x: 0, y: 8, w: 1440, h: 892 }, frame)).toBe(false)
		expect(inside({ x: 64, y: 8, w: 1368, h: 900 }, frame)).toBe(false)
	})
})
