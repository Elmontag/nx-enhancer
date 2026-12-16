import type { ShellState } from '@/shared/types'

import { describe, expect, it, vi } from 'vitest'
import { createAppsStore } from '@/shell/apps'

const app = (id: string, extra = {}) => ({ id, name: id.toUpperCase(), href: '/index.php/apps/' + id + '/', icon: '/apps/' + id + '/img/app.svg', active: false, unread: 0, ...extra })

function state(over: Partial<ShellState> = {}): ShellState {
	return {
		apps: ['dashboard', 'files', 'photos', 'calendar', 'mail', 'deck', 'notes', 'music', 'tasks', 'spreed'].map((id) => app(id, { active: id === 'files' })),
		rail: { pinned: [], customized: false, max: 5 },
		seenApps: [],
		firstRun: false,
		features: {},
		...over,
	} as unknown as ShellState
}

describe('apps store', () => {
	it('starts with the first apps, capped at the maximum', () => {
		const s = createAppsStore(state(), vi.fn().mockResolvedValue(undefined))
		expect(s.state.pinned).toEqual(['dashboard', 'files', 'photos', 'calendar', 'mail'])
	})
	it('ignores unknown and malicious entries', () => {
		const bad = state({ apps: [app('files'), { id: '../x', name: 'x', href: '/x' }, app('evil', { href: 'javascript:alert(1)' }), app('ext', { href: 'https://evil.example/' })] as never, rail: { pinned: ['files', 'ghost'], customized: true, max: 12 } })
		const s = createAppsStore(bad, vi.fn().mockResolvedValue(undefined))
		expect(s.state.apps.map((a) => a.id)).toEqual(['files'])
		expect(s.state.pinned).toEqual(['files'])
	})
	it('pins, moves and unpins and saves each change', async () => {
		const save = vi.fn().mockResolvedValue(undefined)
		const s = createAppsStore(state({ rail: { pinned: ['files', 'mail'], customized: true, max: 3 } }), save)
		save.mockClear()
		await s.pin('music', 0)
		expect(s.state.pinned).toEqual(['music', 'files', 'mail'])
		await s.pin('deck')
		expect(s.state.pinned).toHaveLength(3)
		expect(s.canPin.value).toBe(false)
		await s.move('music', 2)
		expect(s.state.pinned).toEqual(['files', 'mail', 'music'])
		await s.unpin('mail')
		expect(s.state.pinned).toEqual(['files', 'music'])
		expect(save).toHaveBeenLastCalledWith({ rail_pinned: ['files', 'music'], rail_customized: true })
	})
	it('marks apps installed later as new, but not on first run', () => {
		const save = vi.fn().mockResolvedValue(undefined)
		const first = createAppsStore(state({ firstRun: true }), save)
		expect(first.isFresh('music')).toBe(false)
		const later = createAppsStore(state({ seenApps: ['files', 'dashboard'] }), save)
		expect(later.isFresh('music')).toBe(true)
		expect(later.isFresh('files')).toBe(false)
	})
})
