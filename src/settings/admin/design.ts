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
/** Longest name the server takes. */
const NAME_MAX = 60
/** Longest CSS of a design in bytes (Schema::CUSTOM_CSS_MAX). */
export const CSS_MAX = 2 * 1024 * 1024
/**
 * The designer on the website of NX Enhancer, in the language of the page: German or English.
 *
 * @param language language of the page, e.g. de_DE
 * @param template bundled template to begin with; the designer has each of them as "standard-…"
 */
export const designerUrl = (language: string, template = '') => `https://nxenhancer.de/${/^de\b|^de_/i.test(language) ? '' : 'en/'}designer.html${template && '#standard-' + template}`
export const OWN_ID = /^own-[a-z0-9]{6,32}$/

/** The template the designer draws its designs on. */
const DESIGNER_BASE = 'wolkenblau'

/**
 * Whether CSS was made with the designer: it writes its settings into a line of its own.
 *
 * @param css CSS of a design
 */
export const fromDesigner = (css: string) => /^ \* nxs:\{/m.test(css)

/**
 * Own designs out of the stored value; anything malformed is left out. Those of the designer stand
 * on the template they are drawn on, whatever is stored (as in ThemeService::ownDesigns()).
 *
 * @param value theme_own as the server sends it
 */
export function ownDesigns(value: unknown): OwnDesign[] {
	return (Array.isArray(value) ? value : [])
		.filter((d): d is Record<string, unknown> => typeof d === 'object' && d !== null && OWN_ID.test(String(d.id)))
		.map((d) => ({ id: String(d.id), name: String(d.name ?? ''), base: String(d.base ?? ''), css: String(d.css ?? '') }))
		.map((d) => (fromDesigner(d.css) ? { ...d, base: DESIGNER_BASE } : d))
}

/**
 * A new own design on the given base, with a name not yet taken. The template is only named, never
 * changed.
 *
 * @param taken designs that exist
 * @param base bundled template to start from, '' for none
 * @param name what it is called
 */
export function newDesign(taken: OwnDesign[], base: string, name: string): OwnDesign {
	const bytes = crypto.getRandomValues(new Uint8Array(6))
	const id = 'own-' + [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
	return { id, name: freeName(taken, name), base, css: '' }
}

/**
 * The name itself, or with a number when a design has it already.
 *
 * @param taken designs that exist
 * @param wanted name
 */
function freeName(taken: OwnDesign[], wanted: string): string {
	const names = new Set(taken.map((d) => d.name))
	let name = wanted
	for (let i = 2; names.has(name); i++) {
		name = wanted.slice(0, NAME_MAX - 3) + ' ' + i
	}
	return name
}

/** First line of an exported file: name and base, which the CSS itself does not know. */
const HEAD = /^\uFEFF?\/\* nxe-design: (\{.*\}) \*\/\r?\n/
/** The settings the designer writes into its files. */
const DESIGNER = /^ \* nxs:(\{.*\})\r?$/m

/**
 * One value out of a line of JSON, '' when there is none.
 *
 * @param json text
 * @param key name
 */
function textIn(json: string | undefined, key: string): string {
	try {
		const v = JSON.parse(json ?? '{}')?.[key]
		return typeof v === 'string' ? v.trim() : ''
	} catch {
		return ''
	}
}

/**
 * An own design as a file: its CSS as it is, so the designer can still open it, below one line
 * with name and base.
 *
 * @param design the own design
 */
export function designFile(design: OwnDesign): { name: string, text: string } {
	const head = JSON.stringify({ name: design.name, base: design.base }).replaceAll('*/', '*\\/')
	const name = design.name.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
	return { name: (name || 'design') + '.css', text: `/* nxe-design: ${head} */\n${design.css}` }
}

/**
 * Name, base and CSS out of a file: exported here, made with the designer, or any stylesheet.
 *
 * @param text what is in the file
 * @param file its name, for a stylesheet that does not say its own
 * @param templates bundled templates; a base that is not among them counts as none
 * @return null when there is no CSS in it
 */
export function readDesign(text: string, file: string, templates: Template[]): Omit<OwnDesign, 'id'> | null {
	const head = HEAD.exec(text)?.[1]
	const css = text.replace(HEAD, '').replace(/^\uFEFF/, '')
	const made = DESIGNER.exec(css)?.[1]
	try {
		const sheet = new CSSStyleSheet()
		sheet.replaceSync(css)
		if (!sheet.cssRules.length) {
			return null
		}
	} catch {
		return null
	}
	const base = fromDesigner(css) ? DESIGNER_BASE : textIn(head, 'base')
	const name = textIn(head, 'name') || textIn(made, 'name') || file.replace(/\.css$/i, '').trim()
	return { name: name.slice(0, NAME_MAX), base: templates.some((x) => x.id === base) ? base : '', css }
}

/**
 * A design from a file as a new own design; one of the same name stays as it is, and it never
 * goes by the name of a bundled template.
 *
 * @param taken designs that exist
 * @param read what the file holds
 * @param templates bundled templates
 */
export function importedDesign(taken: OwnDesign[], read: Omit<OwnDesign, 'id'>, templates: Template[]): OwnDesign {
	const name = templates.some((x) => x.name === read.name) ? t('{name} (customized)', { name: read.name }) : read.name
	return { ...newDesign(taken, read.base, name || t('Own design')), css: read.css }
}

/**
 * The design a file is probably a new version of: the same name here, or the same name in the
 * designer, which stays when a design is renamed here. Only a guess, so the person is asked.
 *
 * @param taken designs that exist
 * @param read what the file holds
 * @param current the chosen design, first in line when several match
 */
export function earlierVersion(taken: OwnDesign[], read: Omit<OwnDesign, 'id'>, current: string): OwnDesign | undefined {
	const inDesigner = (css: string) => textIn(DESIGNER.exec(css)?.[1], 'name')
	const made = inDesigner(read.css)
	const same = taken.filter((d) => d.name === read.name || (made !== '' && inDesigner(d.css) === made))
	return same.find((d) => d.id === current) ?? same.find((d) => d.name === read.name) ?? same.at(-1)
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

/**
 * #rgb widened to #rrggbb, '' for anything that is no plain colour.
 *
 * @param v value of a custom property
 */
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
