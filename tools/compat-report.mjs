// SPDX-FileCopyrightText: 2026 NX Enhancer contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Lists every version-specific adaptation (marker "@nc-compat <versions>: <reason>").
//   node tools/compat-report.mjs            report grouped by version
//   node tools/compat-report.mjs --check    exit 1 on malformed markers (used by the unit tests)
//   node tools/compat-report.mjs --drop 34  only markers that become obsolete when 34 is dropped
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

export const MARKER = /@nc-compat\b(.*)$/
export const FORMAT = /^@nc-compat (\d{2})(\+|-(\d{2}))?: \S.*$/

const ROOTS = ['src', 'lib', 'templates']
const EXT = /\.(ts|vue|scss|css|php|js)$/

export function scan(root = process.cwd()) {
	const out = []
	const walk = (dir) => {
		for (const name of readdirSync(dir)) {
			const p = join(dir, name)
			if (statSync(p).isDirectory()) {
				walk(p)
			} else if (EXT.test(name)) {
				readFileSync(p, 'utf8').split('\n').forEach((line, i) => {
					const m = MARKER.exec(line)
					if (!m || line.includes('@nc-compat <versions>') || line.includes('MARKER') || line.includes('FORMAT')) {
						return
					}
					const text = ('@nc-compat' + m[1]).replace(/\s*\*\/\s*$/, '').trim()
					const f = FORMAT.exec(text)
					out.push({ file: relative(root, p), line: i + 1, text, ok: !!f, from: f ? +f[1] : 0, to: f ? (f[2] === '+' ? Infinity : f[3] ? +f[3] : +f[1]) : 0 })
				})
			}
		}
	}
	ROOTS.forEach((r) => { try { walk(join(root, r)) } catch { /* missing root */ } })
	return out
}

if (import.meta.url === `file://${process.argv[1]}`) {
	const all = scan()
	const bad = all.filter((m) => !m.ok)
	if (process.argv.includes('--check')) {
		bad.forEach((m) => console.error(`${m.file}:${m.line}: malformed marker: ${m.text}`))
		process.exit(bad.length ? 1 : 0)
	}
	const drop = process.argv.indexOf('--drop')
	const list = drop > 0 ? all.filter((m) => m.ok && m.to <= +process.argv[drop + 1]) : all
	const groups = new Map()
	list.forEach((m) => {
		const key = m.ok ? (m.to === Infinity ? `${m.from}+` : m.from === m.to ? `${m.from}` : `${m.from}-${m.to}`) : 'MALFORMED'
		groups.set(key, [...(groups.get(key) ?? []), m])
	})
	for (const [k, ms] of [...groups].sort()) {
		console.log(`\n## Nextcloud ${k} (${ms.length})`)
		ms.forEach((m) => console.log(`  ${m.file}:${m.line}  ${m.text.replace(/^@nc-compat [^:]+: /, '')}`))
	}
	console.log(`\n${all.length} markers, ${bad.length} malformed`)
}
