/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { OwnDesign, Template } from '@/settings/admin/design'

import { describe, expect, it } from 'vitest'
import { ownColours } from '@/settings/admin/design'

const templates: Template[] = [
	{ id: 'schmiede', name: 'Schmiede', description: '', primary: '#7A3B3B', background: '#1B1917' },
]
const nextcloud = { primary: '#00679e', background: '#00679e' }
const own = (base: string, css = ''): OwnDesign => ({ id: 'own-abcdef', name: 'Mine', base, css })

describe('pictures of own designs', () => {
	it('without a base they look like Nextcloud, whatever design is active', () => {
		expect(ownColours(own(''), templates, nextcloud)).toEqual(nextcloud)
	})

	it('take the colours of their base', () => {
		expect(ownColours(own('schmiede'), templates, nextcloud)).toEqual({ primary: '#7A3B3B', background: '#1B1917' })
	})

	it('a base that is gone counts as none', () => {
		expect(ownColours(own('vanished'), templates, nextcloud)).toEqual(nextcloud)
	})

	it('colours set in their own CSS win, the last one counts', () => {
		const css = ':root { --color-primary-element: #123456; }\n[data-theme-dark] { --color-primary-element: #ABC; --color-background-plain: #0a0b0c !important; }'
		expect(ownColours(own('schmiede', css), templates, nextcloud)).toEqual({ primary: '#aabbcc', background: '#0a0b0c' })
	})

	it('--color-primary stands in for --color-primary-element', () => {
		expect(ownColours(own('', ':root{--color-primary:#ff0000}'), templates, nextcloud).primary).toBe('#ff0000')
	})

	it('ignores values that are no plain colour, and comments', () => {
		const css = '/* --color-primary-element: #ffffff; */ :root { --color-primary-element: var(--x); --color-background-plain: rgb(1 2 3); }'
		expect(ownColours(own('schmiede', css), templates, nextcloud)).toEqual({ primary: '#7A3B3B', background: '#1B1917' })
	})
})
