import type { Shortcut } from '@/shared/types'

import { describe, expect, it, vi } from 'vitest'
import { deviceKind, trimmedPath, worthKeeping } from '@/shell/features/continuity/recent'
import { matchAction, standardActions } from '@/shell/features/palette/actions'
import { guessIcon } from '@/shell/features/shortcuts/icons'
import { createShortcutStore, currentPage, pageTitle } from '@/shell/features/shortcuts/store'
import { meetingLink } from '@/widgets/common/caldav'

const sc = (id: string, url: string, extra: Partial<Shortcut> = {}): Shortcut => ({ id, title: id, url, icon: 'link', ...extra })

describe('shortcuts', () => {
	it('drops unsafe entries and keeps shared ones read-only', () => {
		const s = createShortcutStore(
			[sc('a', '/apps/files/'), sc('b', 'https://evil.example/'), sc('c', 'javascript:alert(1)'), sc('d', '/apps/deck/', { icon: 'skull' as never })],
			[sc('shared-x', 'https://intranet.example/'), sc('shared-y', 'javascript:alert(1)')],
			vi.fn().mockResolvedValue(undefined),
		)
		expect(s.state.own.map((x) => x.id)).toEqual(['a', 'd'])
		expect(s.state.own[1]!.icon).toBe('link')
		expect(s.state.shared.map((x) => x.id)).toEqual(['shared-x'])
		expect(s.all.value.map((x) => x.id)).toEqual(['shared-x', 'a', 'd'])
		expect(s.external(s.state.shared[0]!)).toBe(true)
	})

	it('adds pages of this cloud only, once, and saves without the shared flag', async () => {
		const save = vi.fn().mockResolvedValue(undefined)
		const s = createShortcutStore([], [], save)
		expect(await s.add('/apps/calendar/', 'Calendar')).toBe(true)
		expect(await s.add('/apps/calendar/', 'Again')).toBe(false)
		expect(await s.add('https://evil.example/', 'Evil')).toBe(false)
		expect(s.state.own[0]!.icon).toBe('calendar')
		const saved = save.mock.calls.at(-1)![0].shortcuts
		expect(saved[0]).not.toHaveProperty('shared')
		expect(saved[0].id).toMatch(/^[a-z0-9]{6,32}$/)
		await s.add('/apps/files/', 'Files')
		await s.move(s.state.own[1]!.id, 0)
		expect(s.state.own.map((x) => x.title)).toEqual(['Files', 'Calendar'])
		await s.remove(s.state.own[0]!.id)
		expect(s.state.own.map((x) => x.title)).toEqual(['Calendar'])
	})

	it('stops at 50', async () => {
		const s = createShortcutStore(Array.from({ length: 50 }, (_, i) => sc('id' + String(i).padStart(6, '0'), '/apps/x/' + i)), [], vi.fn().mockResolvedValue(undefined))
		expect(s.canAdd.value).toBe(false)
		expect(await s.add('/apps/y/', 'y')).toBe(false)
	})

	it('reads the current page without tokens and a readable title', () => {
		const loc = { href: 'https://cloud.example/index.php/apps/files/?dir=/Fotos&requesttoken=abc&nxe=on#x' } as Location
		expect(currentPage(loc)).toBe('/index.php/apps/files/?dir=%2FFotos#x')
		expect(pageTitle('Fotos - Dateien - Nextcloud')).toBe('Fotos - Dateien')
		expect(pageTitle('')).toBe('…')
		expect(guessIcon('photos')).toBe('image')
	})
})

describe('remembered pages', () => {
	it('keep the folder and the open file, nothing that was typed', () => {
		expect(trimmedPath('/index.php/apps/files/files/12?dir=%2FFotos&openfile=true&query=secret')).toBe('/index.php/apps/files/files/12?dir=%2FFotos&openfile=true')
		expect(trimmedPath('/index.php/apps/mail/compose?to=a%40b.example&subject=x&body=y')).toBe('/index.php/apps/mail/compose')
		expect(trimmedPath('/index.php/apps/music/#/album/3?q=x')).toBe('/index.php/apps/music/#/album/3')
		expect(trimmedPath('/index.php/apps/calendar/timeGridWeek/now')).toBe('/index.php/apps/calendar/timeGridWeek/now')
	})
})

describe('meeting links', () => {
	it('prefers a Talk room of this cloud, else the first https link', () => {
		expect(meetingLink(['Raum 3', 'Join: https://meet.example/abc and https://cloud.example/call/abcd1234'])).toBe('https://cloud.example/call/abcd1234')
		expect(meetingLink([undefined, 'https://meet.example/abc)', ''])).toBe('https://meet.example/abc')
		expect(meetingLink(['http://insecure.example/x', 'javascript:alert(1)'])).toBe(null)
		expect(meetingLink(['https://cloud.example.evil.example/call/abcd1234'])).toBe('https://cloud.example.evil.example/call/abcd1234')
	})
})

describe('continuity', () => {
	it('knows the device kind', () => {
		expect(deviceKind(1440, 900, false)).toBe('desktop')
		expect(deviceKind(390, 844, true)).toBe('phone')
		expect(deviceKind(1024, 768, true)).toBe('tablet')
	})
	it('keeps real pages only', () => {
		expect(worthKeeping('/index.php/apps/files/?dir=/x')).toBe(true)
		expect(worthKeeping('/index.php/f/12')).toBe(true)
		expect(worthKeeping('/index.php/apps/files/?dir=/search')).toBe(true)
		expect(worthKeeping('/index.php/apps/files/search?query=a')).toBe(false)
		expect(worthKeeping('/index.php/apps/music/#/search')).toBe(false)
		expect(worthKeeping('/index.php/apps/dashboard/')).toBe(false)
		expect(worthKeeping('/index.php/settings/user')).toBe(false)
		expect(worthKeeping('/index.php/apps/files/' + 'x'.repeat(1100))).toBe(false)
	})
})

describe('palette actions', () => {
	it('offers only actions of enabled apps, and only for a query', () => {
		const none = standardActions({ text: '', enabled: {}, shortcuts: null })
		expect(none).toEqual([])
		const all = standardActions({ text: '', enabled: { user_status: true, theming: true }, shortcuts: null })
		expect(all.map((a) => a.id)).toContain('status-dnd')
		expect(all.filter((a) => matchAction(a, '')).length).toBe(0)
		expect(all.filter((a) => matchAction(a, 'dark')).map((a) => a.id)).toEqual(['theme-dark'])
		expect(all.filter((a) => matchAction(a, 'status busy')).map((a) => a.id)).toEqual(['status-busy'])
	})
})
