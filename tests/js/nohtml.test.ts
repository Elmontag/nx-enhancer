/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// The app description promises that content of other apps is shown as text, never as HTML.
// This keeps every way of turning a string into markup out of the code.
const ROOT = resolve(__dirname, '../..')

function files(dir: string, ext: RegExp): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
		const p = join(dir, e.name)
		return e.isDirectory() ? files(p, ext) : ext.test(e.name) ? [p] : []
	})
}

const SINKS: [string, RegExp][] = [
	['v-html', /\bv-html\b/],
	['innerHTML', /\binnerHTML\b/],
	['outerHTML', /\bouterHTML\b/],
	['insertAdjacentHTML', /\binsertAdjacentHTML\b/],
	['document.write', /\bdocument\.write(ln)?\b/],
	['srcdoc', /\bsrcdoc\b/],
	['createContextualFragment', /\bcreateContextualFragment\b/],
	['setHTML', /\bsetHTML(Unsafe)?\b/],
	['parseHTMLUnsafe', /\bparseHTMLUnsafe\b/],
	['DOMParser for HTML', /parseFromString\([^)]*text\/html/],
	['render function with innerHTML prop', /\binnerHTML\s*:/],
]

describe('no string becomes HTML', () => {
	it('the front end has no way to insert markup', () => {
		const hits = files(join(ROOT, 'src'), /\.(ts|vue|js)$/).flatMap((f) => {
			const text = readFileSync(f, 'utf8')
			return SINKS.filter(([, re]) => re.test(text)).map(([name]) => `${f.slice(ROOT.length + 1)}: ${name}`)
		})
		expect(hits).toEqual([])
	})

	it('the PHP templates escape everything they print', () => {
		const hits = files(join(ROOT, 'templates'), /\.php$/).filter((f) => /print_unescaped|<\?=|\becho\b/.test(readFileSync(f, 'utf8')))
		expect(hits).toEqual([])
	})

	it('the check would notice', () => {
		expect(SINKS.some(([, re]) => re.test('<div v-html="x" />'))).toBe(true)
		expect(SINKS.some(([, re]) => re.test('el.innerHTML = s'))).toBe(true)
		expect(SINKS.some(([, re]) => re.test('new DOMParser().parseFromString(s, \'text/html\')'))).toBe(true)
	})
})
