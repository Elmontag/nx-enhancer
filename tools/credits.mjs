// SPDX-FileCopyrightText: 2026 NX Enhancer contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// After the build: lists the code of others in the bundle (from js/*.license, written by the build),
// with license, version, authors and homepage from node_modules, plus fonts and icons.
// The settings show it under "Licenses and credits"; it always matches what ships.
//   node tools/credits.mjs   (runs as postbuild)
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const OUT = 'js/nxenhancer-credits.json'

/** Packages named in the license files of the bundle, without NX Enhancer itself. */
export function bundled(dir = 'js') {
	const found = new Map()
	for (const f of readdirSync(dir).filter((x) => x.endsWith('.mjs.license'))) {
		let name = null
		for (const line of readFileSync(join(dir, f), 'utf8').split('\n')) {
			const pkg = /^- (\S+)$/.exec(line)
			const field = /^\t- (version|license): (.+)$/.exec(line)
			if (pkg) {
				name = pkg[1]
				found.set(name, found.get(name) ?? { name })
			} else if (field && name) {
				found.get(name)[field[1]] = field[2].trim()
			}
		}
	}
	found.delete('nxenhancer')
	return [...found.values()]
}

const https = (u) => (typeof u === 'string' && /^https:\/\/[^\s"'<>]+$/.test(u) ? u : undefined)
const person = (a) => (typeof a === 'string' ? a.replace(/\s*[<(].*$/, '') : a?.name)

/** Authors and homepage from the package itself. */
export function describe(p, modules = 'node_modules') {
	const file = join(modules, p.name, 'package.json')
	const meta = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
	const repo = typeof meta.repository === 'string' ? meta.repository : meta.repository?.url
	const home = https(meta.homepage) ?? https(repo?.replace(/^git\+/, '').replace(/\.git$/, ''))
	const by = person(meta.author) || meta.contributors?.map(person).filter(Boolean).slice(0, 3).join(', ') || `${p.name} developers`
	return { ...p, by, home }
}

/** Fonts embedded in the templates, from themes/FONTS.md. */
export function fonts(md = readFileSync('themes/FONTS.md', 'utf8')) {
	return [...md.matchAll(/^\| ([^|]+?) \| [^|]+ \| (Copyright [^|]+?) \|$/gm)]
		.filter((m) => m[1] !== 'Font')
		.map((m) => ({ name: m[1].replace(/, subset renamed.*$/, ''), license: 'OFL-1.1', by: m[2].replace(/^Copyright (\(c\) )?/, '').replace(/ \(https?:[^)]*\)/, ''), home: https(/\((https:[^)]+)\)/.exec(m[2])?.[1]) }))
}

if (import.meta.url === `file://${process.argv[1]}`) {
	const list = [
		...bundled().map((p) => describe(p)),
		// the icons in img/ are drawn after Lucide, which contains parts of Feather
		{ name: 'Feather (in Lucide)', license: 'MIT', by: 'Cole Bemis', home: 'https://feathericons.com' },
		...fonts(),
	].sort((a, b) => a.name.localeCompare(b.name))
	writeFileSync(OUT, JSON.stringify(list, null, '\t') + '\n')
	writeFileSync(OUT + '.license', 'SPDX-FileCopyrightText: 2026 NX Enhancer contributors\nSPDX-License-Identifier: AGPL-3.0-or-later\n')
	console.log(`${OUT}: ${list.length} entries`)
}
