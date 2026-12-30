/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { Look, OwnDesign, Template } from '@/settings/admin/design'

import { describe, expect, it } from 'vitest'
import { designerEditUrl, designerUrl, designFile, earlierVersion, importedDesign, newDesign, ownDesigns, ownLooks, plainLooks, readDesign } from '@/settings/admin/design'

const day: Look = { primary: '#7A3B3B', background: '#F1EDEB', rail: '#f2f1ee80', card: '#fafaf8', scene: 'url("data:image/svg+xml,day")' }
const night: Look = { primary: '#A65A50', background: '#241E1B', rail: '#100f0d80', card: '#171614', scene: 'url("data:image/svg+xml,night")' }
const templates: Template[] = [
	{ id: 'schmiede', name: 'Schmiede', description: '', primary: '#7A3B3B', background: '#1B1917', light: day, dark: night },
]
const nextcloud = { primary: '#00679e', background: '#00679e' }
const own = (base: string, css = ''): OwnDesign => ({ id: 'own-abcdef', name: 'Mine', base, css })

function ownColours(...a: Parameters<typeof ownLooks>) {
	const { primary, background } = ownLooks(...a).light
	return { primary, background }
}

describe('pictures of own designs', () => {
	it('without a base they look like Nextcloud, whatever design is active', () => {
		expect(ownColours(own(''), templates, nextcloud)).toEqual(nextcloud)
	})

	it('take the picture of their base, by day and by night', () => {
		expect(ownLooks(own('schmiede'), templates, nextcloud)).toEqual({ light: day, dark: night })
		expect(ownLooks(own(''), templates, nextcloud)).toEqual(plainLooks(nextcloud))
	})

	it('a base that is gone counts as none', () => {
		expect(ownColours(own('vanished'), templates, nextcloud)).toEqual(nextcloud)
	})

	it('colours set in their own CSS win, those of the light look', () => {
		const css = ':root { --color-primary-element: #ABC; }\n:root, [data-theme-light] { --color-background-plain: #0a0b0c !important; }\n[data-theme-dark] { --color-primary-element: #123456; }\n@media (prefers-color-scheme: dark) { :root { --color-primary-element: #123456; } }'
		expect(ownColours(own('schmiede', css), templates, nextcloud)).toEqual({ primary: '#aabbcc', background: '#0a0b0c' })
	})

	it('the night takes what counts always and what counts by night', () => {
		const at = (css: string) => ownLooks(own('schmiede', css), templates, nextcloud).dark
		expect(at(':root { --color-primary-element: #abc; }').primary).toBe('#aabbcc')
		expect(at('[data-theme-light] { --color-primary-element: #abc; }').primary).toBe(night.primary)
		expect(at(':root { --color-primary-element: #abc; } @media (prefers-color-scheme: dark) { :root, [data-theme-default] { --color-primary-element: #123456; } }').primary).toBe('#123456')
		expect(at('[data-theme-dark] { --color-primary-element: #123456; } @media (max-width: 600px) { :root { --color-primary-element: #ffffff; } }').primary).toBe('#123456')
	})

	it('--color-primary stands in for --color-primary-element', () => {
		expect(ownColours(own('', ':root{--color-primary:#ff0000}'), templates, nextcloud).primary).toBe('#ff0000')
	})

	it('ignores values that are no plain colour, and comments', () => {
		const css = '/* --color-primary-element: #ffffff; */ :root { --color-primary-element: var(--x); --color-background-plain: rgb(1 2 3); }'
		expect(ownColours(own('schmiede', css), templates, nextcloud)).toEqual({ primary: day.primary, background: day.background })
	})

	it('designs of the CSS assistant: ground, bar, cards and picture through their own names', () => {
		const pic = 'url("data:image/svg+xml,%3Csvg xmlns=\'x\' transform=\'scale(2)\'/%3E")'
		const css = `:root { --theme-scene-day: ${pic}; } :root, [data-theme-default] { --theme-scene: var(--theme-scene-day); --theme-ground-plain: #f3f7fa; --nxs-rail: rgba(255, 255, 255, 0.4); --nxs-card: #fff; }`
		expect(ownLooks(own('schmiede', css), templates, nextcloud).light).toEqual({ primary: '#7A3B3B', background: '#f3f7fa', rail: 'rgba(255, 255, 255, 0.4)', card: '#fff', scene: pic })
	})

	it('never loads anything from elsewhere and survives broken CSS', () => {
		const css = ':root { --theme-scene: url("https://x.example/a.png"); --nxs-rail: url(//x.example/b); --nxs-card: var(--nxs-card); }'
		expect(ownLooks(own('schmiede', css), templates, nextcloud).light).toEqual(day)
		expect(ownLooks(own('schmiede', '}}{ :root { --x'), templates, nextcloud).light.primary).toBe('#7A3B3B')
	})
})

describe('link to the designer', () => {
	it('leads to the German page in German, to the English one in every other language', () => {
		for (const l of ['de', 'de_DE', 'de-AT']) {
			expect(designerUrl(l)).toBe('https://nxenhancer.de/designer.html')
		}
		for (const l of ['en', 'den', 'fr', '']) {
			expect(designerUrl(l)).toBe('https://nxenhancer.de/en/designer.html')
		}
		// the page hands on what looks like #standard-schmiede (designer.astro)
		expect(designerUrl('de', 'schmiede')).toBe('https://nxenhancer.de/designer.html#standard-schmiede')
	})

	it('takes the settings of a design along, under the name it has here', () => {
		const made = (settings: string, rest = '') => ({ ...own('wolkenblau', `/*\n * nxs:${settings}\n */\n:root { --a: 1; }\n${rest}`), name: 'Gletscher (angepasst) für ÄÖ' })
		const url = designerEditUrl('de', made('{"name":"Gletscher","primary":"#85ced1"}'))
		// the same address stands in the tests of the designer (designer/test/all.test.js)
		expect(url).toBe('https://nxenhancer.de/designer.html#design=eyJuYW1lIjoiR2xldHNjaGVyIChhbmdlcGFzc3QpIGbDvHIgw4TDliIsInByaW1hcnkiOiIjODVjZWQxIn0')
		const inside = (d: OwnDesign) => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(designerEditUrl('de', d).split('=')[1]!.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))))
		// a name the designer would change stays the one in the file, by which it is recognised as well
		for (const name of ['A/B', 'x'.repeat(41), 'Sea “one”']) {
			expect(inside({ ...made('{"name":"Gletscher"}'), name }).name).toBe('Gletscher')
		}
		// these need the file
		expect(designerEditUrl('de', own('schmiede', ':root { --a: 1; }'))).toBe('')
		expect(designerEditUrl('de', made('{broken}'))).toBe('')
		expect(designerEditUrl('de', made('{"name":"A"}', ':root { --theme-scene-day: url("data:image/webp;base64,AAAA"); }'))).toBe('')
		expect(designerEditUrl('de', made('{"name":"A","font":"eigen"}', "@font-face { font-family: 'Eigene Schrift'; }"))).toBe('')
	})
})

describe('designs as files', () => {
	const bundled: Template[] = [...templates, { id: 'wolkenblau', name: 'Wolkenblau', description: '', primary: '', background: '', light: day, dark: night }]
	const made = '/*\n * Meer – eigenes Design für NX Enhancer\n * nxs:{"name":"Meer","style":"frost"}\n */\n/* nxe-rules: base open */\n:root { --nxs-rail: #fff; }\n'

	it('come back as they were exported, whatever the name is', () => {
		for (const name of ['Mine', 'Ende */ a{color:red}', '"Zitat" \\ Ü', '…']) {
			const d = { ...own('schmiede', ':root { --nxs-rail: #fff; }\n'), name }
			const file = designFile(d)
			expect(file.text.indexOf('*/')).toBe(file.text.indexOf('\n') - 2)
			expect(file.name).toMatch(/^[a-z0-9-]+\.css$/)
			expect(readDesign(file.text, file.name, bundled)).toEqual({ name, base: 'schmiede', css: d.css })
		}
	})

	it('of the designer bring their name and start from Wolkenblau', () => {
		expect(readDesign(made, 'x.css', bundled)).toEqual({ name: 'Meer', base: 'wolkenblau', css: made })
		expect(readDesign('\uFEFF' + made.replaceAll('\n', '\r\n'), 'x.css', bundled)).toMatchObject({ name: 'Meer', base: 'wolkenblau' })
	})

	it('of the designer stand on Wolkenblau whatever was stored or exported, all others keep their base', () => {
		const stored = [own('schmiede', made), own('', made.replaceAll('\n', '\r\n')), own('schmiede', 'a { color: red }'), own('', '/* nxs:{ */')]
		expect(ownDesigns(stored).map((d) => d.base)).toEqual(['wolkenblau', 'wolkenblau', 'schmiede', ''])
		expect(readDesign(designFile(own('schmiede', made)).text, 'x.css', bundled)).toMatchObject({ name: 'Mine', base: 'wolkenblau' })
	})

	it('a customized template is an empty design on it, with a name of its own', () => {
		const first = newDesign([], 'schmiede', 'Schmiede (customized)')
		expect(first).toMatchObject({ name: 'Schmiede (customized)', base: 'schmiede', css: '' })
		expect(newDesign([first], 'schmiede', 'Schmiede (customized)').name).toBe('Schmiede (customized) 2')
	})

	it('any other stylesheet is named after its file and has no base', () => {
		expect(readDesign('a { color: red }', 'Firma blau.CSS', bundled)).toEqual({ name: 'Firma blau', base: '', css: 'a { color: red }' })
	})

	it('unknown bases count as none, damaged lines do no harm, files without CSS are refused', () => {
		expect(readDesign('/* nxe-design: {"name":"A","base":"../x"} */\na { color: red }', 'x.css', bundled)).toMatchObject({ name: 'A', base: '' })
		expect(readDesign('/* nxe-design: {"name":1,} */\na { color: red }', 'x.css', bundled)).toMatchObject({ name: 'x', base: '' })
		expect(readDesign('/* nxe-design: {"name":["A"]} */\na { color: red }', 'x.css', bundled)).toMatchObject({ name: 'x' })
		expect(readDesign('just some text', 'x.css', bundled)).toBeNull()
		expect(readDesign('', 'x.css', bundled)).toBeNull()
	})

	it('do not go by the name of a bundled template, which stands right beside them', () => {
		expect(importedDesign([], { name: 'Schmiede', base: 'wolkenblau', css: made }, bundled).name).toBe('Schmiede (customized)')
	})

	it('find the design they are a new version of, also when it was renamed here', () => {
		const read = { name: 'Meer', base: 'wolkenblau', css: made.replace('#fff', '#000') }
		const a = { ...own('wolkenblau', made), id: 'own-aaaaaa', name: 'Our look' }, b = { ...a, id: 'own-bbbbbb' }, c = { ...own(''), id: 'own-cccccc', name: 'Meer' }
		expect(earlierVersion([a, own('')], read, '')).toBe(a)
		// several: the chosen one, else the one of the same name, else the latest
		expect(earlierVersion([a, b, c], read, 'own-aaaaaa')).toBe(a)
		expect(earlierVersion([a, b, c], read, 'schmiede')).toBe(c)
		expect(earlierVersion([a, b], read, 'schmiede')).toBe(b)
		expect(earlierVersion([own('', made.replaceAll('Meer', 'See'))], read, '')).toBeUndefined()
		// stylesheets without a name of the designer do not match each other
		expect(earlierVersion([own('', 'a { color: red }')], { name: 'x', base: '', css: 'b { color: red }' }, '')).toBeUndefined()
	})

	it('never replace a design of the same name, and stay within the length of names', () => {
		const long = 'x'.repeat(60)
		const taken = [{ ...own(''), name: 'Meer' }, { ...own(''), name: long }]
		expect(importedDesign(taken, { name: 'Meer', base: '', css: 'a' }, bundled)).toMatchObject({ name: 'Meer 2', css: 'a', id: expect.stringMatching(/^own-[0-9a-f]{12}$/) })
		expect(importedDesign(taken, { name: long, base: '', css: '' }, bundled).name).toHaveLength(59)
		expect(readDesign('a { color: red }', 'y'.repeat(90) + '.css', bundled)!.name).toHaveLength(60)
	})
})
