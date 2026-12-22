/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h } from 'vue'
import { freeze, recall, remember, thaw } from '@/shared/remember'
import { cutOf } from '@/shell/features/dashboard/cut'
import { forgetDevice } from '@/shell/features/logout'
import { useLoader } from '@/widgets/common/useLoader'

beforeEach(() => sessionStorage.clear())
const settled = () => new Promise((resolve) => { setTimeout(resolve, 5) })

describe('remembered answers', () => {
	it('keep dates, also nested ones, and everything else as it was', () => {
		const v = { a: [{ start: new Date(5), t: '2026-01-01T00:00:00.000Z', n: null }], d: new Date(7) }
		expect(thaw(freeze(v))).toEqual(v)
	})
	it('are gone after logout and after half a day', () => {
		remember('x', { a: 1 })
		expect(recall('x')).toEqual({ a: 1 })
		forgetDevice()
		expect(recall('x')).toBeNull()
		remember('x', { a: 1 })
		vi.useFakeTimers({ now: Date.now() + 13 * 3600_000 })
		expect(recall('x')).toBeNull()
		vi.useRealTimers()
	})
	it('that are unreadable or too large count as nothing', () => {
		remember('x', 'y'.repeat(300_000))
		expect(recall('x')).toBeNull()
		remember('x', 1)
		sessionStorage.setItem(sessionStorage.key(0)!, '{broken')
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
