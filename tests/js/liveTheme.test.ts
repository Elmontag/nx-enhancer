/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { refreshTheme } from '@/shared/liveTheme'

vi.mock('@/shared/api', () => ({ ocs: vi.fn(async () => ({ background: 'color' })) }))

const links = () => [...document.head.querySelectorAll<HTMLLinkElement>('link[href*="/apps/nxenhancer/theme.css"]')]
const flags = () => document.head.querySelector<HTMLMetaElement>('meta[name="nxenhancer-shell"]')!.content.split(' ')

/** happy-dom does not fetch stylesheets; it reports them as loaded, or as failed. */
function loads(ok: boolean) {
	(window as unknown as { happyDOM: { settings: { handleDisabledFileLoadingAsSuccess: boolean } } }).happyDOM.settings.handleDisabledFileLoadingAsSuccess = ok
}

describe('a saved design shows without loading the page again', () => {
	beforeEach(() => {
		document.head.innerHTML = '<meta name="nxenhancer-shell" content="rail bare"><link rel="stylesheet" href="/core/css/server.css">'
		loads(true)
	})

	it('swaps the stylesheet in once loaded, after the old one, and drops "bare"', async () => {
		document.head.insertAdjacentHTML('beforeend', '<link rel="stylesheet" href="/index.php/apps/nxenhancer/theme.css?v=old">')
		vi.stubGlobal('fetch', vi.fn(async () => new Response(':root { --a: 1 }')))
		await refreshTheme()
		expect(links()).toHaveLength(1)
		expect(links()[0]?.href).toMatch(/theme\.css\?v=live-/)
		expect(flags()).toEqual(['rail'])
		expect(document.head.querySelector<HTMLMetaElement>('meta[name="theme-bg"]')?.content).toBe('color')
	})

	it('without any design the stylesheet goes and Nextcloud\'s own look comes back', async () => {
		document.head.querySelector('meta[name="nxenhancer-shell"]')!.setAttribute('content', 'rail')
		document.head.insertAdjacentHTML('beforeend', '<link rel="stylesheet" href="/index.php/apps/nxenhancer/theme.css?v=old">')
		vi.stubGlobal('fetch', vi.fn(async () => new Response('')))
		await refreshTheme()
		expect(links()).toHaveLength(0)
		expect(flags()).toEqual(['rail', 'bare'])
	})

	it('keeps the old design if the new one cannot be loaded', async () => {
		document.head.insertAdjacentHTML('beforeend', '<link rel="stylesheet" href="/index.php/apps/nxenhancer/theme.css?v=old">')
		vi.stubGlobal('fetch', vi.fn(async () => new Response(':root{}')))
		loads(false)
		await expect(refreshTheme()).rejects.toThrow()
		expect(links().some((l) => l.href.endsWith('v=old'))).toBe(true)
	})
})
