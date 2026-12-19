import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
// @ts-expect-error plain ES module of the tools, no type declarations
import { problems } from '../../tools/compat-report.mjs'

const marker = (from: number, to: number, ok = true) => ({ file: 'src/x.ts', line: 1, text: '@nc-compat 34: reason', ok, from, to })

describe('@nc-compat markers', () => {
	it('are all well-formed and none is dead', () => {
		const root = resolve(__dirname, '../..')
		const out = execFileSync('node', ['tools/compat-report.mjs'], { cwd: root, encoding: 'utf8' })
		expect(out).toMatch(/\d+ markers, 0 malformed, supported \d+-\d+/)
		// --check exits non-zero on malformed or dead markers (throws here)
		execFileSync('node', ['tools/compat-report.mjs', '--check'], { cwd: root })
	})

	it('code only for versions below the supported range is an error, not a hint', () => {
		const { errors, hints } = problems([marker(33, 33), marker(33, 34), marker(33, Infinity), marker(34, Infinity), marker(35, 35)], { min: 34 })
		expect(errors).toEqual([expect.stringContaining('below the supported minimum 34')])
		expect(hints).toEqual([expect.stringContaining('can be written as 34'), expect.stringContaining('can be written as 34+')])
	})

	it('malformed and reversed ranges are errors', () => {
		const { errors } = problems([marker(0, 0, false), marker(35, 34)], { min: 34 })
		expect(errors).toEqual([expect.stringContaining('malformed'), expect.stringContaining('ends before it starts')])
	})

	it('markers for versions not yet supported are allowed: that is how a new major is prepared', () => {
		expect(problems([marker(36, Infinity), marker(37, 37)], { min: 34 })).toEqual({ errors: [], hints: [] })
	})
})
