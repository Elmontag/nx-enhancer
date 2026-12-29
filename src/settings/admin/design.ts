/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { t } from '@/shared/l10n'

/** A bundled template as the server describes it. */
export interface Template { id: string, name: string, description: string, primary: string, background: string }

/** An own design: a bundled template as base (or none) plus own CSS. */
export interface OwnDesign { id: string, name: string, base: string, css: string }

/** As many as the server takes (Schema::OWN_DESIGNS_MAX). */
export const OWN_MAX = 8
export const OWN_ID = /^own-[a-z0-9]{6,32}$/

/**
 * Own designs out of the stored value; anything malformed is left out.
 *
 * @param value theme_own as the server sends it
 */
export function ownDesigns(value: unknown): OwnDesign[] {
	return (Array.isArray(value) ? value : [])
		.filter((d): d is Record<string, unknown> => typeof d === 'object' && d !== null && OWN_ID.test(String(d.id)))
		.map((d) => ({ id: String(d.id), name: String(d.name ?? ''), base: String(d.base ?? ''), css: String(d.css ?? '') }))
}

/**
 * A new own design on the given base, with a name not yet taken.
 *
 * @param taken designs that exist
 * @param base bundled template to start from, '' for none
 */
export function newDesign(taken: OwnDesign[], base: string): OwnDesign {
	const bytes = crypto.getRandomValues(new Uint8Array(6))
	const id = 'own-' + [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
	const names = new Set(taken.map((d) => d.name))
	let name = t('Own design')
	for (let i = 2; names.has(name); i++) {
		name = t('Own design') + ' ' + i
	}
	return { id, name, base, css: '' }
}

/** Colours a picture of a design is drawn in; '' where unknown. */
export interface Colours { primary: string, background: string }

/** What the CSS of an own design tells on top; '' where it says nothing. */
export interface Look extends Colours { rail: string, card: string, scene: string }

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i
/** Colours only, nothing that could load something. */
const COLOUR = /^(?:#[0-9a-f]{3,8}|transparent|(?:rgb|hsl|hwb|lab|lch|oklab|oklch|color|color-mix)a?\([^;{}"'\\]*\))$/i
/** Pictures inside the file only. */
const PICTURE = /^url\((?:"data:image\/[a-z+]+[;,][^"\\]*"|'data:image\/[a-z+]+[;,][^'\\]*'|data:image\/[a-z+]+[;,][^"'()\\\s]*)\)$/i
/** Selectors that stand for the page in the light look: :root, body, [data-theme-light], … */
const PAGE = /^(?:(?::root|html|body|\[data-theme-(?:default|light)\]|\[data-themes[*~]?=["']?(?:default|light)["']?\])\s*)+$/i

/**
 * The custom properties a stylesheet gives the page in the light look, references resolved.
 * The browser reads the CSS itself, without applying it anywhere; blocks for the dark look
 * and for certain screens are left out.
 *
 * @param css stylesheet
 * @return reads one property, '' when it is not there
 */
function lightValues(css: string): (name: string) => string {
	const found = new Map<string, string>()
	try {
		const sheet = new CSSStyleSheet()
		sheet.replaceSync(css)
		for (const rule of Array.from(sheet.cssRules)) {
			const { selectorText, style } = rule as CSSStyleRule
			if (!selectorText?.split(',').some((x) => PAGE.test(x.trim()))) {
				continue
			}
			for (const name of Array.from(style)) {
				if (name.startsWith('--')) {
					found.set(name, style.getPropertyValue(name).trim())
				}
			}
		}
	} catch {
		// not readable: drawn like its base
	}
	const read = (name: string, depth = 0): string => {
		const value = found.get(name) ?? ''
		const ref = /^var\(\s*(--[\w-]+)\s*(?:,([^()]*))?\)$/.exec(value)
		return ref && depth < 8 ? read(ref[1]!, depth + 1) || (ref[2] ?? '').trim() : value
	}
	return read
}

/** #rgb widened to #rrggbb, '' for anything that is no plain colour. */
const plainHex = (v: string) => !HEX.test(v) ? '' : v.length === 4 ? '#' + [...v.slice(1).toLowerCase()].map((c) => c + c).join('') : v.toLowerCase()

/**
 * How an own design looks, for its picture: what its CSS says for the light look, else its base,
 * else Nextcloud's own colours. Never those of the design that is active right now.
 *
 * @param design the own design
 * @param templates bundled templates
 * @param nextcloud Nextcloud's colours without any design
 */
export function ownLook(design: OwnDesign, templates: Template[], nextcloud: Colours): Look {
	const base = templates.find((x) => x.id === design.base) ?? nextcloud
	const value = lightValues(design.css)
	const first = (names: string[], ok: (v: string) => string) => names.map((n) => ok(value(n))).find(Boolean) ?? ''
	const colour = (v: string) => COLOUR.test(v) ? v : ''
	return {
		primary: first(['--color-primary-element', '--color-primary'], plainHex) || base.primary,
		// own designs from the designer name their ground --theme-ground-plain
		background: first(['--color-background-plain', '--theme-ground-plain'], plainHex) || base.background,
		rail: first(['--nxs-rail'], colour),
		card: first(['--nxs-card'], colour),
		scene: first(['--theme-scene'], (v) => PICTURE.test(v) ? v : ''),
	}
}
