// SPDX-FileCopyrightText: 2026 NX Enhancer contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The theme templates share one frame (themes/frame.css): all rules, and the values every
// template has in common. A template (themes/<id>.css) only holds what makes it different:
//   :root { … }   scenes, title font, color behind the login
//   .light { … }  colors by day        .dark { … }  colors by night
// ThemeService puts both together; fonts lie in themes/fonts/ and are linked, not embedded.
//
// node tools/import-themes.mjs                     – refresh the hashes in the manifest (after editing by hand)
// node tools/import-themes.mjs <dir> [source=id …] – import complete stylesheets of the theme generator
//   (<dir>/schmiede.css, …; a file named differently from its template is given as source=id).
//   Their rules have to match themes/frame.css; --frame takes over the rules of the import instead.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const DIR = 'themes'
const MANIFEST = join(DIR, 'manifest.json')
const FONTS = join(DIR, 'fonts/fonts.json')
const FRAME = join(DIR, 'frame.css')
/** Where the rules begin in a complete stylesheet; everything before are values. */
const RULES = '/* ---------- Hintergrund: genau eine Ebene'
/** Colors stay in every template, even where all of them happen to agree today. */
const ALWAYS_OWN = /^--color-primary(-element)?-text(-dark)?:/

const FRAME_HEAD = `/*
 * NX Enhancer – shared frame of all theme templates: every rule, and the values they have in common.
 * ThemeService fills in the template at the three marks (see tools/import-themes.mjs); what stands
 * there comes later and therefore wins. After changes: node tools/import-themes.mjs
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
`
const read = (f) => readFileSync(f, 'utf8')
/** The text of a file, null when there is none. */
const readIf = (f) => {
	try {
		return read(f)
	} catch (e) {
		if (e.code === 'ENOENT') return null
		throw e
	}
}
const json = (f, d) => writeFileSync(f, JSON.stringify(d, null, '\t') + '\n')
const lines = (s) => s.split('\n').map((l) => l.trim()).filter((l) => l !== '')

/** A complete stylesheet, taken apart. */
function split(id, css) {
	css = css.replace(/^\/\*[\s\S]*?\*\/\s*/, '').replaceAll('.cs-on', '.nxe-shell')
	if (/url\(\s*["']?(https?:|\/\/)/i.test(css) || /@import/i.test(css)) throw new Error(id + ': external resource')
	const fonts = [...css.matchAll(/@font-face\s*\{([^}]*)\}\s*/g)].map(([, b]) => {
		const get = (p) => new RegExp(p + ':\\s*([^;]+);').exec(b)?.[1].replace(/['"]/g, '')
		return { family: get('font-family'), weight: get('font-weight'), data: Buffer.from(/base64,([^)"']+)/.exec(b)[1], 'base64') }
	})
	css = css.replace(/@font-face\s*\{[^}]*\}\s*/g, '')
	const at = css.indexOf(RULES)
	if (at < 0) throw new Error(id + ': unknown structure')
	const blocks = [...css.slice(0, at).matchAll(/^ *([^\n{}/@ ][^{}]*?) *\{\n([\s\S]*?)\n *\}/gm)].map((m) => ({ sel: m[1], body: m[2] }))
	const [root, light, dark, chosen] = blocks
	const same = (a, b) => lines(a.body).join('\n') === lines(b.body).join('\n')
	// dark stands twice: for a dark system, and chosen by the user
	if (blocks.length !== 4 || !same(dark, chosen)) throw new Error(id + ': unknown palettes')
	// color behind the login: the only value that stood within the rules
	const plain = /--color-background-plain: (#[0-9a-f]{6});\s*--color-background-plain-text: (#[0-9a-f]{6});/i.exec(css.slice(at))
	if (!plain) throw new Error(id + ': no login color')
	const rules = css.slice(at)
		.replaceAll(plain[0], plain[0].replace(plain[1], 'var(--theme-plain)').replace(plain[2], 'var(--theme-plain-text)'))
		.replaceAll(`background: ${plain[1]} `, 'background: var(--theme-plain) ')
	return { id, fonts, root: [...lines(root.body), `--theme-plain: ${plain[1]};`, `--theme-plain-text: ${plain[2]};`], light: lines(light.body), dark: lines(dark.body), rules, values: css.slice(0, at) }
}

const block = (sel, list) => `${sel} {\n${list.map((l) => '  ' + l).join('\n')}\n}\n`
const isValue = (l) => l.startsWith('--')

function importAll(dir, args) {
	const force = args.includes('--frame')
	const from = Object.fromEntries(args.filter((a) => a.includes('=')).map((a) => a.split('=').reverse()))
	const manifest = JSON.parse(read(MANIFEST))
	const parts = manifest
		.map((t) => ({ t, css: readIf(join(dir, (from[t.id] ?? t.id) + '.css')) }))
		.filter(({ css }) => css !== null)
		.map(({ t, css }) => ({ t, ...split(t.id, css) }))
	if (parts.length === 0) throw new Error('no templates in ' + dir)
	for (const p of parts) {
		if (p.rules !== parts[0].rules) throw new Error(`${p.id}: other rules than ${parts[0].id}`)
	}
	const before = force ? null : readIf(FRAME)
	const own = before === null ? null : frameValues(before)
	const common = {}
	for (const mode of ['light', 'dark']) {
		const all = parts[0][mode].filter((l) => isValue(l) && !ALWAYS_OWN.test(l) && parts.every((p) => p[mode].includes(l)))
		common[mode] = own ? own[mode] : all
	}
	const frame = own ? null : buildFrame(parts[0], common)
	if (own && !before.endsWith(parts[0].rules)) throw new Error('the rules differ from themes/frame.css; use --frame to take them over')
	if (frame) writeFileSync(FRAME, frame)
	const fonts = JSON.parse(readIf(FONTS) ?? '[]')
	mkdirSync(join(DIR, 'fonts'), { recursive: true })
	for (const p of parts) {
		for (const f of p.fonts) {
			const file = `${f.family}-${f.weight}`.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.woff2'
			writeFileSync(join(DIR, 'fonts', file), f.data)
			const i = fonts.findIndex((x) => x.file === file)
			fonts.splice(i < 0 ? fonts.length : i, i < 0 ? 0 : 1, { family: f.family, weight: f.weight, file })
		}
		const rest = (mode) => p[mode].filter((l) => isValue(l) && !common[mode].includes(l))
		writeFileSync(join(DIR, p.id + '.css'), `/*
 * NX Enhancer theme template "${p.t.name}" – ${p.t.description}
 * Recommended in Administration → Theming: primary color ${p.t.primary}, background color ${p.t.background}
 * Only what differs from the shared frame, see frame.css
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
${block(':root', p.root)}
${block('.light', rest('light'))}
${block('.dark', rest('dark'))}`)
	}
	json(FONTS, fonts)
	console.log('imported', parts.length, 'templates')
}

/** Values the frame gives for each mode. */
function frameValues(css) {
	const get = (mode) => lines(css.slice(0, css.indexOf(`/* @${mode} */`)).split('{').pop()).filter(isValue)
	return { light: get('light'), dark: get('dark') }
}

/** The value blocks keep their order and selectors; the marks take the template's lines. */
function buildFrame(p, common) {
	let i = 0
	const mode = ['root', 'light', 'dark', 'dark']
	const values = p.values.replace(/^( *)([^\n{}/@ ][^{}]*?) *\{\n[\s\S]*?\n *\}/gm, (_, pad, sel) => {
		const m = mode[i++]
		return [`${pad}${sel} {`, ...(common[m] ?? []).map((l) => `${pad}  ${l}`), `${pad}  /* @${m} */`, `${pad}}`].join('\n')
	})
	return FRAME_HEAD + values + p.rules
}

/** Part of the stylesheet's URL, so browsers fetch a changed template right away. */
function refresh() {
	const frame = read(FRAME)
	const fonts = JSON.parse(read(FONTS))
	json(MANIFEST, JSON.parse(read(MANIFEST)).map(({ file, hash, fonts: _, ...t }) => {
		const css = read(join(DIR, t.id + '.css'))
		return {
			...t,
			fonts: [...new Set(fonts.map((f) => f.family))].filter((f) => css.includes(f)),
			hash: createHash('sha256').update(frame + css + JSON.stringify(fonts)).digest('hex').slice(0, 12),
		}
	}))
	console.log('manifest refreshed')
}

const [dir, ...args] = process.argv.slice(2)
if (dir) importAll(dir, args)
refresh()
