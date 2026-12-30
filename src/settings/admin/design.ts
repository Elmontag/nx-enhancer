/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { t } from '@/shared/l10n'

/** Colours a picture of a design is drawn in; '' where unknown. */
export interface Colours { primary: string, background: string }

/** The whole picture, by day or by night; '' where a design says nothing. */
export interface Look extends Colours { rail: string, card: string, scene: string }
export interface Looks { light: Look, dark: Look }

/** A bundled template as the server describes it: the colours it recommends, and how it looks. */
export interface Template extends Colours, Looks { id: string, name: string, description: string }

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

/** The settings the designer writes into its files. */
const DESIGNER = /^ \* nxs:(\{.*\})\r?$/m
/** Names the designer keeps as they are. */
const DESIGNER_NAME = /^[\p{L}\p{N}.,&()+-](?:[\p{L}\p{N} .,&()+-]{0,38}[\p{L}\p{N}.,&()+-])?$/u
/** An own picture or typeface: too large for an address, the designer needs the file. */
const DESIGNER_DATA = /--theme-scene-day: url\("data:image\/(?:webp|jpeg|png);|font-family: 'Eigene Schrift'/

/**
 * Address that opens a design made with the designer there again, its settings behind the "#":
 * browsers never send that part to the website. '' when it takes the file.
 *
 * @param language language of the page
 * @param design the own design
 */
export function designerEditUrl(language: string, design: OwnDesign): string {
	const made = DESIGNER.exec(design.css)?.[1] ?? ''
	if (!made || made.length > 4000 || DESIGNER_DATA.test(design.css)) {
		return ''
	}
	try {
		// under the name it has here, so its file is recognised as the new version
		const settings = { ...JSON.parse(made), ...(DESIGNER_NAME.test(design.name) && { name: design.name }) }
		const text = String.fromCharCode(...new TextEncoder().encode(JSON.stringify(settings)))
		return designerUrl(language) + '#design=' + btoa(text).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
	} catch {
		return ''
	}
}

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

/**
 * Nextcloud without any design: bar and cards on the background colour, which is the same day
 * and night.
 *
 * @param colours its colours
 */
export function plainLooks(colours: Colours): Looks {
	return {
		light: { ...colours, rail: '#ffffff', card: 'rgba(255, 255, 255, .92)', scene: '' },
		dark: { ...colours, rail: '#171717', card: 'rgba(23, 23, 23, .92)', scene: '' },
	}
}

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i
/** Colours only, nothing that could load something. */
const COLOUR = /^(?:#[0-9a-f]{3,8}|transparent|(?:rgb|hsl|hwb|lab|lch|oklab|oklch|color|color-mix)a?\([^;{}"'\\]*\))$/i
/** Pictures inside the file only. */
const PICTURE = /^url\((?:"data:image\/[a-z+]+[;,][^"\\]*"|'data:image\/[a-z+]+[;,][^'\\]*'|data:image\/[a-z+]+[;,][^"'()\\\s]*)\)$/i
/** Selectors that stand for the page in one look: :root, body, [data-theme-light], … */
const page = (look: string) => new RegExp(`^(?:(?::root|html|body|\\[data-theme-(?:default|${look})\\]|\\[data-themes[*~]?=["']?(?:default|${look})["']?\\])\\s*)+$`, 'i')
const PAGE = { light: page('light'), dark: page('dark') }

/**
 * The custom properties a stylesheet gives the page in one look, references resolved. The
 * browser reads the CSS itself, without applying it anywhere; blocks for the other look and
 * for certain screens are left out.
 *
 * @param css stylesheet
 * @param look light or dark
 * @return reads one property, '' when it is not there
 */
function pageValues(css: string, look: keyof Looks): (name: string) => string {
	const found = new Map<string, string>()
	const collect = (rules: CSSRuleList) => {
		for (const rule of Array.from(rules)) {
			const { selectorText, style, media, cssRules } = rule as CSSStyleRule & CSSMediaRule
			if (look === 'dark' && /^\(prefers-color-scheme:\s*dark\)$/i.test(media?.mediaText ?? '')) {
				collect(cssRules)
			}
			if (!selectorText?.split(',').some((x) => PAGE[look].test(x.trim()))) {
				continue
			}
			for (const name of Array.from(style)) {
				if (name.startsWith('--')) {
					found.set(name, style.getPropertyValue(name).trim())
				}
			}
		}
	}
	try {
		const sheet = new CSSStyleSheet()
		sheet.replaceSync(css)
		collect(sheet.cssRules)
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
 * How an own design looks, for its picture: what its CSS says, else its base, else Nextcloud's
 * own colours. Never those of the design that is active right now.
 *
 * @param design the own design
 * @param templates bundled templates
 * @param nextcloud Nextcloud's colours without any design
 */
export function ownLooks(design: OwnDesign, templates: Template[], nextcloud: Colours): Looks {
	const base = templates.find((x) => x.id === design.base) ?? plainLooks(nextcloud)
	return { light: ownLook(design.css, 'light', base.light), dark: ownLook(design.css, 'dark', base.dark) }
}

/**
 * One half of the picture.
 *
 * @param css CSS of the design
 * @param look light or dark
 * @param base what it stands on
 */
function ownLook(css: string, look: keyof Looks, base: Look): Look {
	const value = pageValues(css, look)
	const first = (names: string[], ok: (v: string) => string) => names.map((n) => ok(value(n))).find(Boolean) ?? ''
	const colour = (v: string) => COLOUR.test(v) ? v : ''
	return {
		primary: first(['--color-primary-element', '--color-primary'], plainHex) || base.primary,
		// own designs from the designer name their ground --theme-ground-plain
		background: first(['--color-background-plain', '--theme-ground-plain'], plainHex) || base.background,
		rail: first(['--nxs-rail'], colour) || base.rail,
		card: first(['--nxs-card'], colour) || base.card,
		scene: first(['--theme-scene'], (v) => PICTURE.test(v) ? v : '') || base.scene,
	}
}
