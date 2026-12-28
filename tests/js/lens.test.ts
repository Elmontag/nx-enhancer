/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'
import { THEME_EVENT } from '@/shared/marks'
import { useLens, useTags } from '@/shell/features/rail/lens'

it('there is a lens only while the design asks for one', () => {
	const lens = useLens()
	expect(lens.value).toBe(false)
	document.documentElement.style.setProperty('--nxe-lens-zoom', '1.4')
	window.dispatchEvent(new Event(THEME_EVENT))
	expect(lens.value).toBe(true)
	document.documentElement.style.removeProperty('--nxe-lens-zoom')
	window.dispatchEvent(new Event(THEME_EVENT))
	expect(lens.value).toBe(false)
})

it('names are labels only while the design asks for it', () => {
	const tags = useTags()
	expect(tags.value).toBe(false)
	document.documentElement.style.setProperty('--nxe-rail-names', ' tag')
	window.dispatchEvent(new Event(THEME_EVENT))
	expect(tags.value).toBe(true)
	document.documentElement.style.removeProperty('--nxe-rail-names')
	window.dispatchEvent(new Event(THEME_EVENT))
	expect(tags.value).toBe(false)
})

it('the shipped designs have none, so nothing changes for them', () => {
	for (const name of ['wolkenblau', 'schmiede', 'bronze', 'nachtwald', 'sternwarte', 'grenzland']) {
		expect(readFileSync(resolve(__dirname, `../../themes/${name}.css`), 'utf8')).not.toMatch(/--nxe-(lens|rail-names)/)
	}
})
