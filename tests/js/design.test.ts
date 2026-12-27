/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { OwnDesign, Template } from '@/settings/admin/design'

import { describe, expect, it } from 'vitest'
import { ownLook } from '@/settings/admin/design'

const templates: Template[] = [
	{ id: 'schmiede', name: 'Schmiede', description: '', primary: '#7A3B3B', background: '#1B1917' },
]
const nextcloud = { primary: '#00679e', background: '#00679e' }
const own = (base: string, css = ''): OwnDesign => ({ id: 'own-abcdef', name: 'Mine', base, css })

function ownColours(...a: Parameters<typeof ownLook>) {
	const { primary, background } = ownLook(...a)
	return { primary, background }
}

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

	it('colours set in their own CSS win, those of the light look', () => {
		const css = ':root { --color-primary-element: #ABC; }\n:root, [data-theme-light] { --color-background-plain: #0a0b0c !important; }\n[data-theme-dark] { --color-primary-element: #123456; }\n@media (prefers-color-scheme: dark) { :root { --color-primary-element: #123456; } }'
		expect(ownColours(own('schmiede', css), templates, nextcloud)).toEqual({ primary: '#aabbcc', background: '#0a0b0c' })
	})

	it('--color-primary stands in for --color-primary-element', () => {
		expect(ownColours(own('', ':root{--color-primary:#ff0000}'), templates, nextcloud).primary).toBe('#ff0000')
	})

	it('ignores values that are no plain colour, and comments', () => {
		const css = '/* --color-primary-element: #ffffff; */ :root { --color-primary-element: var(--x); --color-background-plain: rgb(1 2 3); }'
		expect(ownColours(own('schmiede', css), templates, nextcloud)).toEqual({ primary: '#7A3B3B', background: '#1B1917' })
	})

	it('designs of the CSS assistant: ground, bar, cards and picture through their own names', () => {
		const pic = 'url("data:image/svg+xml,%3Csvg xmlns=\'x\' transform=\'scale(2)\'/%3E")'
		const css = `:root { --theme-scene-day: ${pic}; } :root, [data-theme-default] { --theme-scene: var(--theme-scene-day); --theme-ground-plain: #f3f7fa; --nxs-rail: rgba(255, 255, 255, 0.4); --nxs-card: #fff; }`
		expect(ownLook(own('schmiede', css), templates, nextcloud)).toEqual({ primary: '#7A3B3B', background: '#f3f7fa', rail: 'rgba(255, 255, 255, 0.4)', card: '#fff', scene: pic })
	})

	it('never loads anything from elsewhere and survives broken CSS', () => {
		const css = ':root { --theme-scene: url("https://x.example/a.png"); --nxs-rail: url(//x.example/b); --nxs-card: var(--nxs-card); }'
		expect(ownLook(own('schmiede', css), templates, nextcloud)).toMatchObject({ rail: '', card: '', scene: '' })
		expect(ownLook(own('schmiede', '}}{ :root { --x'), templates, nextcloud).primary).toBe('#7A3B3B')
	})
})
