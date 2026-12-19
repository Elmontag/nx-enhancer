/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { adoptLook } from '@/shell/features/media/look'

/**
 * A stage page as a separate document.
 *
 * @param head markup of its head
 * @param body attributes of its body
 */
function stagePage(head: string, body: Record<string, string>): Document {
	const doc = document.implementation.createHTMLDocument('stage')
	doc.head.innerHTML = head
	for (const [k, v] of Object.entries(body)) {
		doc.body.setAttribute(k, v)
	}
	return doc
}

const themeHrefs = () => [...document.querySelectorAll<HTMLLinkElement>('link[rel=stylesheet]')].map((l) => l.getAttribute('href'))

describe('look of the playing page', () => {
	beforeEach(() => {
		vi.useFakeTimers()
		// happy-dom does not load stylesheets and says so on the console
		vi.spyOn(console, 'error').mockImplementation(() => {})
		document.head.innerHTML = '<link rel="stylesheet" href="/apps/files/app.css">'
			+ '<link rel="stylesheet" class="theme" href="/apps/theming/theme/default.css?plain=1&v=old">'
			+ '<link rel="stylesheet" href="/apps/nxenhancer/theme.css?v=1">'
			+ '<meta name="theme-color" content="#00679e"><meta name="theme-bg" content="image">'
			+ '<meta name="nxenhancer-shell" content="rail media labels">'
		document.body.setAttribute('data-themes', 'default')
		document.body.setAttribute('data-theme-default', '')
	})

	it('takes over theme stylesheets, theme attributes and meta elements', () => {
		const stage = stagePage(
			'<link rel="stylesheet" class="theme" href="/apps/theming/theme/dark.css?plain=1&v=new">'
			+ '<link rel="stylesheet" href="/apps/nxenhancer/theme.css?v=2">'
			+ '<meta name="theme-color" content="#222222"><meta name="theme-edge" content="hard">'
			+ '<meta name="nxenhancer-shell" content="rail palette large">',
			{ 'data-themes': 'dark', 'data-theme-dark': '' },
		)
		adoptLook(stage)
		// new ones first, old ones until loaded
		expect(themeHrefs()).toContain('https://cloud.example/apps/theming/theme/dark.css?plain=1&v=new')
		vi.advanceTimersByTime(5000)
		return Promise.resolve().then(() => Promise.resolve()).then(() => {
			const hrefs = themeHrefs()
			expect(hrefs).not.toContain('/apps/theming/theme/default.css?plain=1&v=old')
			expect(hrefs).toContain('/apps/files/app.css')
			expect(document.body.getAttribute('data-themes')).toBe('dark')
			expect(document.body.hasAttribute('data-theme-default')).toBe(false)
			expect(document.querySelector<HTMLMetaElement>('meta[name=theme-color]')?.content).toBe('#222222')
			// missing on the stage page = default, so gone here as well
			expect(document.querySelector('meta[name=theme-bg]')).toBeNull()
			expect(document.querySelector<HTMLMetaElement>('meta[name=theme-edge]')?.content).toBe('hard')
			// display flags follow, features stay as loaded
			expect(document.querySelector<HTMLMetaElement>('meta[name=nxenhancer-shell]')?.content).toBe('rail media large')
		})
	})

	it('ignores foreign addresses and pages without a theme', () => {
		adoptLook(stagePage('<link rel="stylesheet" href="https://evil.example/apps/theming/theme/x.css">', { 'data-themes': 'evil' }))
		expect(document.body.getAttribute('data-themes')).toBe('default')
		expect(themeHrefs()).toContain('/apps/theming/theme/default.css?plain=1&v=old')
		expect(themeHrefs().some((h) => h?.includes('evil'))).toBe(false)
	})

	it('changes nothing when the look is the same', () => {
		const before = document.head.innerHTML
		adoptLook(stagePage(document.head.innerHTML, { 'data-themes': 'default', 'data-theme-default': '' }))
		expect(document.head.innerHTML).toBe(before)
	})
})
