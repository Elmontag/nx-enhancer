/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (f: string) => readFileSync('themes/' + f, 'utf8')
const templates = JSON.parse(read('manifest.json')) as { id: string, hash: string, fonts: string[] }[]
const fonts = JSON.parse(read('fonts/fonts.json')) as { family: string, file: string }[]
const frame = read('frame.css')

/**
 * Names of the values a block of a template sets.
 *
 * @param css the template
 * @param block its selector
 */
function names(css: string, block: string): string[] {
	const body = css.split(`\n${block} {\n`)[1]?.split('\n}')[0] ?? ''
	return [...body.matchAll(/^\s*(--[\w-]+):/gm)].map((m) => m[1] ?? '').sort()
}

describe('theme templates', () => {
	it('the frame has a place for each part of a template', () => {
		expect(frame.match(/\/\* @\w+ \*\//g)).toEqual(['root', 'light', 'dark', 'dark'].map((m) => `/* @${m} */`))
	})

	it.each(templates)('$id sets the same values as the first template, by day and night', ({ id }) => {
		const css = read(id + '.css')
		const first = read(templates[0]!.id + '.css')
		for (const block of [':root', '.light', '.dark']) {
			expect(names(css, block).length).toBeGreaterThan(10)
			expect(names(css, block)).toEqual(names(first, block))
		}
	})

	it.each(templates)('$id: hash and fonts in the manifest are current (node tools/import-themes.mjs)', ({ id, hash, fonts: used }) => {
		const css = read(id + '.css')
		expect(createHash('sha256').update(frame + css + JSON.stringify(fonts)).digest('hex').slice(0, 12)).toBe(hash)
		expect(used).toEqual([...new Set(fonts.map((f) => f.family))].filter((f) => css.includes(f)))
	})

	it('every font is there and has its license noted', () => {
		for (const f of fonts) {
			expect(existsSync('themes/fonts/' + f.file)).toBe(true)
			expect(read('FONTS.md')).toContain(f.family)
		}
	})
})

describe('rules for designs of the CSS assistant', () => {
	it('high contrast draws all colours from Nextcloud, alike in templates and own designs', () => {
		const lines = (css: string) => css.match(/^\[data-themes\*="[a-z-]*highcontrast"\] \{ --theme-.*\}$/gm) ?? []
		expect(lines(frame)).toHaveLength(2)
		expect(lines(read('rules/base.css'))).toEqual(lines(frame))
		// every colour that a template sets by day and night has to be there, else it follows the device
		const set = lines(frame).join('')
		for (const name of names(read(templates[0]!.id + '.css'), '.light').filter((n) => n.startsWith('--theme-'))) {
			expect(set, name).toContain(name + ':')
		}
	})
	it('the calendar is painted the same in templates and own designs, and only painted', () => {
		const rules = (css: string) => css.match(/^\.fc .*\}$/gm) ?? []
		const shared = rules(frame).filter((r) => !r.startsWith('.fc {'))
		expect(shared.length).toBeGreaterThan(8)
		expect(rules(read('rules/base.css'))).toEqual(expect.arrayContaining(shared))
		// places and sizes belong to FullCalendar: it works out from them where an event lies and what a click means
		expect(shared.join('\n')).not.toMatch(/[;{]\s*(width|height|min-|max-|margin|padding|position|inset|top|left|display|flex|grid|gap|border(-\w+)*-width|translate|transform)/)
	})
	it('an unfolded app name belongs to the rail, not to the floating panels', () => {
		const css = read('rules/base.css')
		expect(css).toMatch(/\n\.nxe-pill \{[^}]*var\(--nxs-btn2\)[^}]*border-radius: var\(--nxs-r-btn\)/)
		expect(css).toMatch(/\n\.nxe-pill\.is-active \{[^}]*var\(--nxs-active-rail\)/)
		expect(css.match(/[^\n]*\.nxe-menu, [^{]*\{/g)?.some((rule) => rule.includes('.nxe-pill'))).toBe(false)
	})
	it('rules leave the settings of the app alone: size, names, edge, places', () => {
		const files = ['base', 'liquid', 'clear', 'open', 'edge', 'knot', 'bar', 'cards', 'sheet', 'head', 'page', 'band', 'events', 'bold']
		const php = readFileSync('lib/Service/DesignRules.php', 'utf8').match(/PARTS = \[(.*?)\]/)![1]!
		expect(php.match(/\w+/g)).toEqual(files)
		for (const f of files) {
			const css = read(`rules/${f}.css`).replace(/\/\*[\s\S]*?\*\//g, '')
			// names in the bar, the edge of the header, the text size: values a person chose
			expect(css, f).not.toMatch(/--(nxe-rail-names|theme-edge|nxe-edge|default-font-size)\s*:/)
			// the width of the bar only where neither "Large" nor "Always show names" decides it
			for (const rule of css.match(/[^{}]+\{[^{}]*--nxe-rail-w\s*:[^{}]*\}/g) ?? []) {
				expect(rule, f).toContain('html:not([data-nxe~="labels"], [data-nxe~="large"])')
			}
			// what stands in the header is never hidden or shown by a design
			expect(css, f).not.toMatch(/nxe-hero__slot[^{]*\{[^}]*display/)
		}
		for (const f of ['head', 'page']) {
			for (const rule of read(`rules/${f}.css`).match(/^.*#app-dashboard.*\{/gm)!) { expect(rule, f).toContain(':not([data-nxe-edge="hard"])') }
		}
	})
})
