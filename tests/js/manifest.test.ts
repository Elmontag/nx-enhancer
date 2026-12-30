/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it } from 'vitest'
import { useOwnManifestEarly } from '@/shell/features/manifest'

const href = () => document.querySelector('link[rel="manifest"]')?.getAttribute('href')

describe('manifest before the page is loaded', () => {
	beforeEach(() => { document.head.innerHTML = '' })

	it.each([
		['/apps/theming/manifest/dashboard?v=1', '/apps/nxenhancer/manifest.webmanifest'],
		['/index.php/apps/theming/manifest/files?v=1', '/index.php/apps/nxenhancer/manifest.webmanifest'],
		['/cloud/index.php/apps/theming/manifest/files', '/cloud/index.php/apps/nxenhancer/manifest.webmanifest'],
	])('%s', (from, to) => {
		document.head.innerHTML = `<link rel="manifest" href="${from}">`
		useOwnManifestEarly()
		expect(href()).toBe(to)
	})

	it('leaves an unknown address and a page without one alone', () => {
		document.head.innerHTML = '<link rel="manifest" href="/core/img/manifest.json">'
		useOwnManifestEarly()
		expect(href()).toBe('/core/img/manifest.json')
		document.head.innerHTML = ''
		useOwnManifestEarly()
		expect(href()).toBeUndefined()
	})
})
