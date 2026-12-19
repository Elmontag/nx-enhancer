import { describe, expect, it } from 'vitest'
import { pick } from '@/shell/features/media/peers'
import { parse } from '@/shell/features/media/protocol'

describe('media channel messages', () => {
	it('accepts valid state and clips strings', () => {
		const m = parse({ t: 'state', state: { host: 'h1', app: 'music', title: 'x'.repeat(1000), artist: 'A', album: '', art: '/core/preview?x=1', playing: true, canPrev: false, canNext: true } })
		expect(m?.t).toBe('state')
		if (m?.t === 'state') {
			expect(m.state.title.length).toBe(300)
			expect(m.state.art).toBe('https://cloud.example/core/preview?x=1')
			expect(m.state.playing).toBe(true)
		}
	})
	it('drops foreign art, bad app ids and odd types', () => {
		const m = parse({ t: 'state', state: { host: 'h', app: '../x', art: 'https://evil.example/a.png', playing: 'yes' } })
		expect(m?.t === 'state' && m.state.art).toBe('')
		expect(m?.t === 'state' && m.state.app).toBeNull()
		expect(m?.t === 'state' && m.state.playing).toBe(false)
	})
	it('rejects unknown commands and shapes', () => {
		expect(parse({ t: 'cmd', host: 'h', c: 'eval' })).toBeNull()
		expect(parse({ t: 'cmd', host: 1, c: 'toggle' })).toBeNull()
		expect(parse({ t: 'nope' })).toBeNull()
		expect(parse('ping')).toBeNull()
		expect(parse(null)).toBeNull()
		expect(parse({ t: 'cmd', host: 'h', c: 'toggle' })).toEqual({ t: 'cmd', host: 'h', c: 'toggle' })
	})
})

describe('one playback at a time, logout', () => {
	it('accepts a claim with its time, and the logout', () => {
		expect(parse({ t: 'claim', host: 'h', at: 5 })).toEqual({ t: 'claim', host: 'h', at: 5 })
		expect(parse({ t: 'logout', extra: 1 })).toEqual({ t: 'logout' })
	})
	it('drops claims without a valid time or host', () => {
		expect(parse({ t: 'claim', host: 'h' })).toBeNull()
		expect(parse({ t: 'claim', host: 'h', at: Infinity })).toBeNull()
		expect(parse({ t: 'claim', at: 1 })).toBeNull()
	})
})

describe('which playback counts', () => {
	const peer = (host: string, playing: boolean, seen: number, played = playing) => ({ seen, played, state: { host, app: null, title: '', artist: '', album: '', art: '', playing, canPrev: false, canNext: false, pos: 0, dur: 0 } })
	const host = (...a: Parameters<typeof pick>) => pick(...a)?.state.host
	it('a paused tab never hides the one that plays, however late it reports', () => {
		expect(host([peer('me', true, 1), peer('tab', false, 9, true)], 'me', null)).toBe('me')
		expect(host([peer('a', true, 1), peer('b', false, 9, true)], 'me', null)).toBe('a')
	})
	it('on the stage the page below counts while it plays; paused, it gives way to one that plays', () => {
		expect(host([peer('below', true, 1), peer('me', true, 9)], 'me', 'below')).toBe('below')
		expect(host([peer('below', false, 1), peer('me', true, 9)], 'me', 'below')).toBe('me')
		expect(host([peer('below', false, 1), peer('tab', true, 9)], 'me', 'below')).toBe('tab')
		// nothing plays: the paused page below is the one to resume
		expect(host([peer('below', false, 1), peer('me', false, 9), peer('tab', false, 9, true)], 'me', 'below')).toBe('below')
	})
	it('ignores tabs that were paused all the time', () => {
		expect(pick([peer('tab', false, 9)], 'me', null)).toBeNull()
		expect(host([peer('tab', false, 9, true)], 'me', null)).toBe('tab')
	})
	it('drops odd positions', () => {
		const m = parse({ t: 'state', state: { host: 'h', pos: 'x', dur: Infinity } })
		expect(m?.t === 'state' && [m.state.pos, m.state.dur]).toEqual([0, 0])
	})
})
