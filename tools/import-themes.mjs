// SPDX-FileCopyrightText: 2026 NX Enhancer contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Imports the theme templates from the theme build output (Custom CSS files) into themes/.
// Usage: node tools/import-themes.mjs <dir with schmiede.css, bronze.css, …> [source=id …]
// A source file named differently from its template is given as source=id (e.g. old=new).
// The source files are produced by the theme generator; here they only get a neutral header
// and the shell marker class (.cs-on → .nxe-shell).
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'

const THEMES = [
	{ id: 'schmiede', name: 'Schmiede', description: 'Oxblood and patina on warm slate, ember dusk over mountain ridges', primary: '#7A3B3B', background: '#1B1917', fonts: ['Instrument Sans', 'Cinzel'] },
	{ id: 'bronze', name: 'Bronze', description: 'Bronze and oxblood on warm slate, golden hills', primary: '#8A6A3F', background: '#1B1916', fonts: ['Instrument Sans', 'Cinzel'] },
	{ id: 'nachtwald', name: 'Nachtwald', description: 'Fir green and heather, moonlit forest at night', primary: '#3F6656', background: '#0D1211', fonts: ['Instrument Sans', 'Cinzel'] },
	{ id: 'sternwarte', name: 'Sternwarte', description: 'Antique gold and parchment under a starry night sky', primary: '#8A6414', background: '#120F09', fonts: ['Instrument Sans', 'Cinzel'] },
	{ id: 'grenzland', name: 'Grenzland', description: 'Brass, moss and parchment, a quiet mountain valley', primary: '#6E5C30', background: '#161913', fonts: ['Alegreya Sans (as "Grenzland Text")', 'Almendra (as "Grenzland Titel")'] },
]

const src = process.argv[2]
if (!src) { console.error('usage: node tools/import-themes.mjs <source dir> [source=id …]'); process.exit(1) }
// template id → name of its source file, where they differ
const from = Object.fromEntries(process.argv.slice(3).map((a) => a.split('=').reverse()))
for (const t of THEMES) {
	let css = readFileSync(join(src, (from[t.id] ?? t.id) + '.css'), 'utf8')
	css = css.replace(/^\/\*[\s\S]*?\*\/\s*/, '')
	if (/url\(\s*["']?(https?:|\/\/)/i.test(css) || /@import/i.test(css)) throw new Error(t.id + ': external resource')
	css = css.replaceAll('.cs-on', '.nxe-shell')
	const head = `/*
 * NX Enhancer theme template "${t.name}" – ${t.description}
 * Recommended in Administration → Theming: primary color ${t.primary}, background color ${t.background}
 * Fonts (embedded, subset): ${t.fonts.join(', ')} – SIL Open Font License 1.1, see LICENSES/OFL-1.1.txt and themes/FONTS.md
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
`
	// part of the stylesheet's URL, so browsers fetch a changed template right away
	t.hash = createHash('sha256').update(head + css).digest('hex').slice(0, 12)
	writeFileSync(join('themes', t.id + '.css'), head + css)
}
// Keep templates built elsewhere (e.g. Wolkenblau from tools/build-default-theme.py) in front
const imported = new Set(THEMES.map((t) => t.id))
const kept = JSON.parse(readFileSync('themes/manifest.json', 'utf8')).filter((t) => !imported.has(t.id))
writeFileSync('themes/manifest.json', JSON.stringify([...kept, ...THEMES.map(({ fonts, ...t }) => ({ ...t, file: t.id + '.css' }))], null, '\t') + '\n')
console.log('imported', THEMES.length, 'themes')
