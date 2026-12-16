import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

describe('@nc-compat markers', () => {
	it('are all well-formed', () => {
		const root = resolve(__dirname, '../..')
		const out = execFileSync('node', ['tools/compat-report.mjs'], { cwd: root, encoding: 'utf8' })
		expect(out).toMatch(/\d+ markers, 0 malformed/)
		// --check exits non-zero on malformed markers (throws here)
		execFileSync('node', ['tools/compat-report.mjs', '--check'], { cwd: root })
	})
})
