/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * Finds app areas that lie under the rail (issue #5: ONLYOFFICE pinned its editor to the
 * window, the rail covered its left side). The geometry is plain functions (unit tested in
 * tests/js/overlap.test.ts); only collecting the boxes and hit testing run in the page.
 */

import type { Page } from '@playwright/test'

export interface Rect { x: number, y: number, w: number, h: number }
export interface Box extends Rect {
	/** tag, id and first classes, for messages */
	el: string
	kind: 'fixed' | 'iframe'
	/** inside the content frame (#content or #content-vue on body) */
	inFrame: boolean
}
export interface Scene { vw: number, vh: number, rail: Rect, frame: Rect, boxes: Box[] }
export interface Candidate { box: Box, x: number, y: number }

/** Less overlap than this on either axis is an edge touching, not a covered area. */
export const MIN_OVERLAP = 8

export function intersect(a: Rect, b: Rect): Rect | null {
	const x = Math.max(a.x, b.x)
	const y = Math.max(a.y, b.y)
	const w = Math.min(a.x + a.w, b.x + b.w) - x
	const h = Math.min(a.y + a.h, b.y + b.h) - y
	return w > 0 && h > 0 ? { x, y, w, h } : null
}

/** An app area, not a tooltip or a badge: it spans at least half the window in one direction. */
export function large(b: Rect, vw: number, vh: number): boolean {
	return b.w >= vw / 2 || b.h >= vh / 2
}

/**
 * Large boxes that share an area with the rail, with the middle of that area: whether the
 * rail or the box is on top there decides the page (hit test), not the geometry.
 */
export function candidates(s: Scene): Candidate[] {
	const out: Candidate[] = []
	for (const box of s.boxes) {
		if (!large(box, s.vw, s.vh)) {
			continue
		}
		const i = intersect(box, s.rail)
		if (i && i.w >= MIN_OVERLAP && i.h >= MIN_OVERLAP) {
			out.push({ box, x: i.x + i.w / 2, y: i.y + i.h / 2 })
		}
	}
	return out
}

/** Whether a box lies inside a frame, with a pixel for rounding. */
export function inside(b: Rect, frame: Rect, tolerance = 1): boolean {
	return b.x >= frame.x - tolerance && b.y >= frame.y - tolerance
		&& b.x + b.w <= frame.x + frame.w + tolerance && b.y + b.h <= frame.y + frame.h + tolerance
}

/** Runs in the page: every visible fixed element and iframe outside the rail. Self-contained. */
export function collect(): Scene {
	const rect = (e: Element) => {
		const r = e.getBoundingClientRect()
		return { x: r.x, y: r.y, w: r.width, h: r.height }
	}
	const header = document.getElementById('header')
	const frame = document.querySelector('body > #content, body > #content-vue')
	const boxes = []
	for (const e of document.querySelectorAll('body *')) {
		if (header?.contains(e)) {
			continue
		}
		const s = getComputedStyle(e)
		const kind = e.tagName === 'IFRAME' ? 'iframe' : s.position === 'fixed' ? 'fixed' : null
		if (!kind || s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) {
			continue
		}
		const r = rect(e)
		if (r.w === 0 || r.h === 0) {
			continue
		}
		const cls = typeof e.className === 'string' ? e.className.trim().split(/\s+/).filter(Boolean).slice(0, 2) : []
		boxes.push({ el: e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + cls.map((c) => '.' + c).join(''), kind: kind as 'fixed' | 'iframe', inFrame: !!frame?.contains(e), ...r })
	}
	return {
		vw: innerWidth,
		vh: innerHeight,
		rail: header ? rect(header) : { x: 0, y: 0, w: 0, h: 0 },
		frame: frame ? rect(frame) : { x: 0, y: 0, w: innerWidth, h: innerHeight },
		boxes,
	}
}

/**
 * Large app areas the rail covers. An area that covers the rail on purpose (the viewer, a
 * dialog) is on top at the hit point and is not reported.
 */
export async function underRail(page: Page): Promise<string[]> {
	const scene = await page.evaluate(collect)
	const list = candidates(scene)
	const covered = await page.evaluate((points) => points.map(([x, y]) => {
		const hit = document.elementFromPoint(x, y)
		return !!hit && !!document.getElementById('header')?.contains(hit)
	}), list.map((c) => [c.x, c.y] as [number, number]))
	return list.filter((_, i) => covered[i]).map((c) => `${c.box.el} at ${Math.round(c.box.x)},${Math.round(c.box.y)} ${Math.round(c.box.w)}×${Math.round(c.box.h)}`)
}
