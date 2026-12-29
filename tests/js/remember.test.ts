/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h } from 'vue'
import { cutOf } from '@/shell/features/dashboard/cut'
import { forgetDevice } from '@/shell/features/logout'

let { freeze, recall, remember, thaw } = await import('@/shared/remember')
let { useLoader } = await import('@/widgets/common/useLoader')

/** As after opening a page: the modules start anew, the storage of the tab stays. */
async function newPage() {
	vi.resetModules();
	({ freeze, recall, remember, thaw } = await import('@/shared/remember'));
	({ useLoader } = await import('@/widgets/common/useLoader'))
}

beforeEach(async () => {
	sessionStorage.clear()
	await newPage()
})
const settled = () => new Promise((resolve) => { setTimeout(resolve, 5) })

describe('remembered answers', () => {
	it('keep dates, also nested ones, and everything else as it was', () => {
		const v = { a: [{ start: new Date(5), t: '2026-01-01T00:00:00.000Z', n: null }], d: new Date(7) }
		expect(thaw(freeze(v))).toEqual(v)
	})
	it('are gone after logout and after half a day', async () => {
		remember('x', { a: 1 })
		expect(recall('x')).toEqual({ a: 1 })
		forgetDevice()
		expect(recall('x')).toBeNull()
		await newPage()
		remember('x', { a: 1 })
		expect(recall('x')).toEqual({ a: 1 })
		vi.useFakeTimers({ now: Date.now() + 13 * 3600_000 })
		expect(recall('x')).toBeNull()
		vi.useRealTimers()
	})
	it('are not put back by a page that is leaving after the storage was cleared', async () => {
		remember('x', 'secret')
		// Nextcloud does this when it notices that the session has ended
		sessionStorage.clear()
		remember('x', 'secret')
		remember('y', 'secret')
		expect(sessionStorage.length).toBe(0)
		await newPage()
		remember('x', 'next session')
		expect(recall('x')).toBe('next session')
	})
	it('go on the login page, with everything else this app kept in the tab; other apps keep theirs', async () => {
		remember('x', 'secret')
		sessionStorage.setItem('nxenhancer.setupcheck', '[]')
		sessionStorage.setItem('nxe-stage-return', '/apps/files')
		sessionStorage.setItem('other', '1')
		await import('@/login')
		expect(Object.keys(sessionStorage)).toEqual(['other'])
	})
	it('that are unreadable or too large count as nothing', () => {
		remember('x', 'y'.repeat(300_000))
		expect(recall('x')).toBeNull()
		remember('x', 1)
		sessionStorage.setItem(Object.keys(sessionStorage).find((k) => k.endsWith(':x'))!, '{broken')
		expect(recall('x')).toBeNull()
	})
})

describe('widgets', () => {
	const widget = (answers: Array<() => Promise<unknown>>, log: string[]) => {
		createApp(defineComponent({
			setup() {
				const l = useLoader(() => answers.shift()!(), 0, 'w')
				return () => {
					const line = l.loading.value ? 'loading' : l.error.value ? 'error' : JSON.stringify(l.data.value)
					log.push(line)
					return h('p', line)
				}
			},
		})).mount(document.createElement('div'))
	}
	it('show the last answer at once and the new one without a loading state in between', async () => {
		const first: string[] = []
		widget([async () => [1]], first)
		await settled()
		expect(first).toEqual(['loading', '[1]'])
		const b: string[] = []
		widget([async () => [1, 2]], b)
		await settled()
		expect(b).toEqual(['[1]', '[1,2]'])
		const c: string[] = []
		widget([async () => [1, 2]], c)
		await settled()
		expect(c).toEqual(['[1,2]'])
	})
	it('say so when the current state cannot be loaded', async () => {
		remember('w', [1])
		const log: string[] = []
		vi.spyOn(console, 'warn').mockImplementation(() => undefined)
		widget([async () => { throw new Error('x') }], log)
		await settled()
		expect(log).toEqual(['[1]', 'error'])
	})
})

describe('cards at the lower edge', () => {
	it.each([
		['cut in the middle', 500, 400, 700, 300, 200],
		['ends right on the edge', 300, 400, 700, 300, 400],
		['ends just above it', 296, 400, 700, 300, 400],
		['stands free', 200, 400, 700, 300, null],
		['below the window', 700, 400, 700, 300, null],
		['nothing more to scroll', 500, 200, 700, 0, null],
	])('%s', (_n, top, height, view, below, cut) => expect(cutOf(top, height, view, below)).toBe(cut))
})
