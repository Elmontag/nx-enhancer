// SPDX-FileCopyrightText: 2026 NX Enhancer contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Lists every version-specific adaptation (marker "@nc-compat <versions>: <reason>") and keeps
// them honest against the range in appinfo/info.xml. Rules and workflow: docs/COMPAT.md.
//   node tools/compat-report.mjs              report grouped by version
//   node tools/compat-report.mjs --check      exit 1 on malformed or dead markers (CI, make appstore, unit tests)
//   node tools/compat-report.mjs --drop 34    markers that become obsolete when 34 is dropped
//   node tools/compat-report.mjs --review 36  markers to look at before 36 is supported (they end just before it)
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

export const MARKER = /@nc-compat\b(.*)$/
export const FORMAT = /^@nc-compat (\d{2})(\+|-(\d{2}))?: \S.*$/

const ROOTS = ['src', 'lib', 'templates']
const EXT = /\.(ts|vue|scss|css|php|js)$/

export function scan(root = process.cwd()) {
	const out = []
	const walk = (dir) => {
		for (const entry of readdirSync(dir, { withFileTypes: true })) {
			const p = join(dir, entry.name)
			if (entry.isDirectory()) {
				walk(p)
			} else if (EXT.test(entry.name)) {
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

/** The supported Nextcloud range from appinfo/info.xml. */
export function supported(root = process.cwd()) {
	const xml = readFileSync(join(root, 'appinfo/info.xml'), 'utf8')
	const m = /<nextcloud\s+min-version="(\d+)"\s+max-version="(\d+)"/.exec(xml)
	if (!m) {
		throw new Error('appinfo/info.xml: no <nextcloud min-version max-version>')
	}
	return { min: +m[1], max: +m[2] }
}

/**
 * Errors make --check fail: a malformed marker, or one that only applies to versions below the
 * supported range (dead code), or a reversed range. Hints are printed only: a range that starts
 * below the minimum still works, it can just be written shorter.
 */
export function problems(markers, { min }) {
	const errors = []
	const hints = []
	for (const m of markers) {
		const at = `${m.file}:${m.line}`
		if (!m.ok) {
			errors.push(`${at}: malformed marker: ${m.text}`)
		} else if (m.to < m.from) {
			errors.push(`${at}: range ends before it starts: ${m.text}`)
		} else if (m.to < min) {
			errors.push(`${at}: only for Nextcloud ${m.to === m.from ? m.from : `${m.from}-${m.to}`}, below the supported minimum ${min}: remove this code`)
		} else if (m.from < min) {
			hints.push(`${at}: starts below the minimum ${min}, can be written as ${min}${m.to === Infinity ? '+' : m.to === min ? '' : `-${m.to}`}`)
		}
	}
	return { errors, hints }
}

const label = (m) => m.ok ? (m.to === Infinity ? `${m.from}+` : m.from === m.to ? `${m.from}` : `${m.from}-${m.to}`) : 'MALFORMED'

function print(list) {
	const groups = new Map()
	list.forEach((m) => groups.set(label(m), [...(groups.get(label(m)) ?? []), m]))
	for (const [k, ms] of [...groups].sort()) {
		console.log(`\n## Nextcloud ${k} (${ms.length})`)
		ms.forEach((m) => console.log(`  ${m.file}:${m.line}  ${m.text.replace(/^@nc-compat [^:]+: /, '')}`))
	}
}

if (import.meta.url === `file://${process.argv[1]}`) {
	const all = scan()
	const range = supported()
	const arg = (flag) => { const i = process.argv.indexOf(flag); return i > 0 ? +process.argv[i + 1] : NaN }
	if (process.argv.includes('--check')) {
		const { errors, hints } = problems(all, range)
		hints.forEach((h) => console.log('hint: ' + h))
		errors.forEach((e) => console.error(e))
		process.exit(errors.length ? 1 : 0)
	}
	const drop = arg('--drop')
	const review = arg('--review')
	if (!Number.isNaN(review)) {
		// a marker ending just before the new version: does the old way still hold there, or does it need a sibling?
		console.log(`Before supporting Nextcloud ${review}: extend each range below to ${review} if it still holds, else add a marked branch for ${review}+.`)
		print(all.filter((m) => m.ok && m.to === review - 1))
	} else {
		print(Number.isNaN(drop) ? all : all.filter((m) => m.ok && m.to <= drop))
	}
	console.log(`\n${all.length} markers, ${all.filter((m) => !m.ok).length} malformed, supported ${range.min}-${range.max}`)
}
