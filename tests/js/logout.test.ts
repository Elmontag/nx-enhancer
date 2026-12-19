/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { forgetDevice, isLogoutUrl, watchLogout } from '@/shell/features/logout'

const flushed = vi.hoisted(() => ({ calls: 0 }))
vi.mock('@/shared/prefs', () => ({ flushPrefs: () => { flushed.calls++; return new Promise(() => undefined) } }))

describe('logging out', () => {
	beforeEach(() => {
		localStorage.clear()
		sessionStorage.clear()
		document.body.innerHTML = ''
	})

	it('knows the logout link of this cloud only', () => {
		expect(isLogoutUrl('/index.php/logout?requesttoken=x')).toBe(true)
		expect(isLogoutUrl('/logout')).toBe(true)
		expect(isLogoutUrl('https://evil.example/index.php/logout')).toBe(false)
		expect(isLogoutUrl('/index.php/apps/files/logout-notes')).toBe(false)
		expect(isLogoutUrl(null)).toBe(false)
	})

	it('forgets short-lived state and caches, never a setting', () => {
		localStorage.setItem('nxenhancer.focus', '{"until":1,"prev":"x","msg":"private"}')
		localStorage.setItem('nxenhancer.inbox.hidden', '{}')
		localStorage.setItem('nxenhancer.off', '1')
		localStorage.setItem('other-app', 'keep')
		sessionStorage.setItem('nxe-media-ended', 'h')
		sessionStorage.setItem('nxenhancer.setupcheck', '[]')
		forgetDevice()
		// settings stay; only short-lived state and caches go
		expect(Object.keys(localStorage).sort()).toEqual(['nxenhancer.focus', 'nxenhancer.inbox.hidden', 'nxenhancer.off', 'other-app'])
		expect(Object.keys(sessionStorage)).toEqual([])
	})

	it('a click on the logout link stops playback and forgets, before the browser leaves', () => {
		const stop = vi.fn()
		watchLogout(stop)
		sessionStorage.setItem('nxe-media-ended', 'h')
		document.body.innerHTML = '<a id="logout" href="/index.php/logout?requesttoken=x"><span>Log out</span></a><a id="files" href="/index.php/apps/files/">Files</a>'
		const click = (id: string) => document.querySelector(`#${id} ${id === 'logout' ? 'span' : ''}`)!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
		click('files')
		expect(stop).not.toHaveBeenCalled()
		click('logout')
		expect(stop).toHaveBeenCalledOnce()
		expect(sessionStorage.getItem('nxe-media-ended')).toBeNull()
		// a setting changed a moment ago is saved before the session ends
		expect(flushed.calls).toBe(1)
	})
})
