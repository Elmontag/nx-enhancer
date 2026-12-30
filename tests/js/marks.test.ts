/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { syncMarks } from '@/shared/marks'

describe('marks at the page', () => {
	it('follow the meta elements, also when one goes', () => {
		document.head.innerHTML = '<meta name="nxenhancer-shell" content="rail large"><meta name="theme-bg" content="none">'
		syncMarks()
		expect(document.documentElement.getAttribute('data-nxe')).toBe('rail large')
		expect(document.documentElement.getAttribute('data-nxe-bg')).toBe('none')
		document.head.querySelector('meta[name="nxenhancer-shell"]')!.remove()
		syncMarks()
		expect(document.documentElement.hasAttribute('data-nxe')).toBe(false)
		expect(document.documentElement.getAttribute('data-nxe-bg')).toBe('none')
	})

	it('our styles never ask the head of the page: that costs seconds on small computers', () => {
		for (const f of readdirSync('src/shell/styles')) {
			const css = readFileSync('src/shell/styles/' + f, 'utf8').replace(/\/\/.*$/gm, '')
			expect(css, f).not.toMatch(/:has\([^)]*meta\[/)
		}
	})
})
