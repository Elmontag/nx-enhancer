/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { shorten } from '@/shared/shorten'
import { applyMonoLogo } from '@/shell/features/logo'

const root = document.documentElement
const real = window.getComputedStyle.bind(window)
const mono = () => root.classList.contains('nxe-logo-mono')

/**
 * A page with an uploaded logo.
 *
 * @param vars custom properties of the page, as Nextcloud or a design set them
 */
function page(vars: Record<string, string>) {
	document.body.innerHTML = '<header id="header"><a id="nextcloud"><div class="logo" style="background-image: url(/apps/theming/image/logoheader?v=1)"></div></a></header>'
	document.body.style.cssText = 'background-color: rgb(255, 255, 255)'
	vi.spyOn(window, 'getComputedStyle').mockImplementation((e, p) => {
		const s = real(e, p)
		return e === document.body ? { backgroundColor: 'rgb(255, 255, 255)', getPropertyValue: (n: string) => vars[n] ?? '' } as CSSStyleDeclaration : s
	})
}

describe('uploaded logo', () => {
	beforeEach(() => { localStorage.clear(); root.className = ''; root.removeAttribute('style') })
	afterEach(() => { vi.restoreAllMocks() })

	it('has its final look at once when the design asks for one color', () => {
		page({ '--theme-logo-mono': '1' })
		void applyMonoLogo(false)
		expect(mono()).toBe(true)
		expect(root.style.getPropertyValue('--nxe-logo')).toContain('/apps/theming/image/logoheader')
	})

	it('uses what was measured on the page before, without waiting', () => {
		page({ '--image-logoheader-custom': '1' })
		void applyMonoLogo(false)
		expect(mono(), 'nothing known yet').toBe(false)
		localStorage.setItem('nxe-logo', JSON.stringify({ [shorten('/apps/theming/image/logoheader?v=1|rgb(255, 255, 255)')]: true }))
		void applyMonoLogo(false)
		expect(mono()).toBe(true)
	})

	it('leaves the default logo and unreadable storage alone', () => {
		localStorage.setItem('nxe-logo', '{broken')
		page({})
		void applyMonoLogo(false)
		expect(mono()).toBe(false)
		page({ '--image-logoheader-custom': '1' })
		void applyMonoLogo(false)
		expect(mono()).toBe(false)
	})
})
