/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { NC } from '@/shared/compat'
import { shorten } from '@/shared/shorten'
import { cssUrl } from '@/shared/url'

/** Below this contrast a logo is hard to find on the rail. */
const MIN_CONTRAST = 1.6

/**
 * Relative luminance (WCAG) of a color.
 *
 * @param rgb red, green, blue from 0 to 255
 */
export function luminance(rgb: ArrayLike<number>): number {
	const c = [0, 1, 2].map((i) => {
		const v = (rgb[i] ?? 0) / 255
		return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
	})
	return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!
}
/**
 * Average luminance of the visible pixels; null for a picture without transparency, which
 * brings a background of its own and must not be turned into a silhouette.
 *
 * @param data pixels as from getImageData
 */
export function logoLuminance(data: Uint8ClampedArray): number | null {
	let sum = 0
	let weight = 0
	let clear = 0
	for (let i = 0; i < data.length; i += 4) {
		const a = data[i + 3]! / 255
		if (a < 0.1) {
			clear++
			continue
		}
		sum += luminance(data.subarray(i, i + 3)) * a
		weight += a
	}
	return !weight || clear < data.length / 4 * 0.05 ? null : sum / weight
}
const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)

/**
 * Pixels of a small canvas, or null when the browser refuses.
 *
 * @param draw paints the canvas
 */
function pixels(draw: (c: CanvasRenderingContext2D, size: number) => void): Uint8ClampedArray | null {
	const size = 32
	const canvas = document.createElement('canvas')
	canvas.width = canvas.height = size
	const c = canvas.getContext('2d')
	if (!c) {
		return null
	}
	try {
		draw(c, size)
		return c.getImageData(0, 0, size, size).data
	} catch {
		return null
	}
}

/**
 * Whether an uploaded logo nearly disappears on the page background, e.g. a white logo
 * on the day scene of a theme.
 *
 * @param url address of the logo
 * @param ground CSS color of the page
 */
async function tooFaint(url: string, ground: string): Promise<boolean> {
	const img = new Image()
	img.src = url
	await img.decode()
	const logo = pixels((c, s) => c.drawImage(img, 0, 0, s, s))
	const page = pixels((c, s) => {
		c.fillStyle = ground
		c.fillRect(0, 0, s, s)
	})
	const l = logo && logoLuminance(logo)
	return l !== null && !!page && contrast(l, luminance(page)) < MIN_CONTRAST
}

/**
 * Answers of tooFaint() by logo and page color, so the logo has its final look in the first
 * picture of the next page. Only shortened names and yes or no; forgotten when logging out
 * (features/logout.ts forgets every key with "nxe-").
 */
const NAME = 'nxe-logo'
/** Answers kept: a few designs, each by day and by night. */
const MAX_ANSWERS = 12

/** What was measured before, empty when there is nothing or it is not readable. */
function answers(): Record<string, boolean> {
	try {
		const all = JSON.parse(localStorage.getItem(NAME) ?? '{}') as unknown
		return all && typeof all === 'object' && !Array.isArray(all) ? all as Record<string, boolean> : {}
	} catch {
		return {}
	}
}

/**
 * Keeps an answer, newest last.
 *
 * @param key logo and page color
 * @param faint what was measured
 */
function keep(key: string, faint: boolean): void {
	try {
		const all = answers()
		delete all[key]
		all[key] = faint
		localStorage.setItem(NAME, JSON.stringify(Object.fromEntries(Object.entries(all).slice(-MAX_ANSWERS))))
	} catch {
		// storage full or not available: measured again on the next page
	}
}

/**
 * Fills the uploaded logo with the rail's ink (as a mask) when the theme asks for it
 * (--theme-logo-mono: 1) or when it could hardly be seen. Only same-origin logos.
 * Called twice: before the first picture, where it only uses what is known, and once the
 * page is there.
 *
 * @param measure whether an unknown logo may be measured now
 */
export async function applyMonoLogo(measure = true): Promise<void> {
	const root = document.documentElement
	const logo = document.querySelector<HTMLElement>(NC.logo)
	const before = root.classList.contains('nxe-logo-mono')
	// the picture is only readable while it is not a mask; nothing is painted in between
	root.classList.remove('nxe-logo-mono')
	if (!logo) {
		return
	}
	const style = getComputedStyle(document.body)
	const m = /url\(["']?([^"')]+)["']?\)/.exec(getComputedStyle(logo).backgroundImage || '')
	const url = m ? cssUrl(m[1]) : null
	if (!m || !url) {
		return
	}
	const show = (mono: boolean) => {
		if (mono) {
			root.style.setProperty('--nxe-logo', url)
		}
		root.classList.toggle('nxe-logo-mono', mono)
	}
	// @nc-compat 34-35: set by the theming app when the administration uploaded a logo; the default one adapts by itself
	const own = !!style.getPropertyValue('--image-logoheader-custom').trim()
	const asked = style.getPropertyValue('--theme-logo-mono').trim() === '1'
	if (asked || !own) {
		show(asked)
		return
	}
	const ground = style.backgroundColor
	const key = shorten(m[1]! + '|' + ground)
	const known = answers()[key]
	if (typeof known === 'boolean') {
		show(known)
		return
	}
	show(before)
	if (measure) {
		const faint = await tooFaint(m[1]!, ground).catch(() => null)
		show(!!faint)
		if (faint !== null) {
			keep(key, faint)
		}
	}
}
