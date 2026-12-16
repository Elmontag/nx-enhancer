import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { t } from '@/shared/l10n'

const ROOT = resolve(__dirname, '../..')

describe('translations', () => {
	it('every text has a German translation (du and Sie) with the same placeholders', () => {
		execFileSync('python3', [join(ROOT, 'tools/l10n/extract.py')])
		const out = mkdtempSync(join(tmpdir(), 'nxe-l10n-'))
		execFileSync('python3', [join(ROOT, 'tools/l10n/build.py'), out])
		for (const lang of ['de', 'de_DE']) {
			const { translations } = JSON.parse(readFileSync(join(out, lang + '.json'), 'utf8')) as { translations: Record<string, string | string[]> }
			for (const [en, de] of Object.entries(translations)) {
				const vars = (s: string) => (s.match(/\{[a-z]+\}|%n/g) ?? []).sort().join()
				const source = en.startsWith('_') ? en.slice(1).split('_::_')[0]! : en
				for (const d of [de].flat()) {
					expect(vars(d), `${lang}: ${en}`).toBe(vars(source))
				}
			}
		}
	})
	it('shows names as they are', () => {
		expect(t('Delete {name}', { name: 'R&D <b>"x"</b>' })).toBe('Delete R&D <b>"x"</b>')
	})
})
