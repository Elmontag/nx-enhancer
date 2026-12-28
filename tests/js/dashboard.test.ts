import { describe, expect, it } from 'vitest'
import { columnsFor, packRows, place } from '@/shell/features/dashboard/grid'
import { fillHead } from '@/shell/features/dashboard/head'
import { guess, isLoading, recallRow, rememberRows, reserve, rowKey } from '@/shell/features/dashboard/heights'
import { markPanels, setPlaces, sizeOf, sizesFor } from '@/shell/features/dashboard/panels'
import { failedLogins, logKey } from '@/widgets/admin/server'
import { accepted } from '@/widgets/common/invitations'

const items = (s: string) => s.split('').map((size, i) => ({ item: String.fromCharCode(97 + i), size: size as 'h' | 's' | 'm' | 'l' }))
const shape = (rows: ReturnType<typeof packRows<string>>) => rows.map((r) => r.map((c) => c.items.map((x) => x.item).join('+') + ':' + c.width).join(' '))

describe('row grid', () => {
	it('fills rows: M takes the next S, three S share a row, L is alone', () => {
		expect(shape(packRows(items('msssl'), 3))).toEqual(['a:4 b:2', 'c:3 d:3', 'e:6'])
		expect(shape(packRows(items('sssm'), 3))).toEqual(['a:2 b:2 c:2', 'd:6'])
	})
	it('pulls an M up next to a single S', () => {
		expect(shape(packRows(items('sm'), 3))).toEqual(['a:2 b:4'])
	})
	it('stacks a flat card with the next small one', () => {
		expect(shape(packRows(items('mhs'), 3))).toEqual(['a:4 b+c:2'])
		const { at, tracks } = place(packRows(items('mhs'), 3))
		expect(tracks).toEqual(['min-content', '1fr'])
		expect(at.get('a')).toEqual({ column: '1 / span 4', row: '1 / span 2' })
		expect(at.get('b')).toEqual({ column: '5 / span 2', row: '1' })
		expect(at.get('c')).toEqual({ column: '5 / span 2', row: '2' })
	})
	it('keeps the order and uses one column on phones', () => {
		expect(shape(packRows(items('lsm'), 1))).toEqual(['a:6', 'b:6', 'c:6'])
		expect(shape(packRows(items('ms'), 2))).toEqual(['a:6', 'b:6'])
		expect([columnsFor(1200), columnsFor(700), columnsFor(400)]).toEqual([3, 2, 1])
	})
	it('only flat-capable widgets may be flat; unknown sizes fall back', () => {
		expect(sizesFor('nxenhancer-capture')).toContain('h')
		expect(sizesFor('calendar')).not.toContain('h')
		expect(sizeOf('calendar', { calendar: 'h' })).toBe('s')
		expect(sizeOf('nxenhancer-today', {})).toBe('m')
	})
})

describe('reserved heights', () => {
	const id = (x: string) => x
	it('a row has at least its last height and grows with its content', () => {
		expect(reserve(['auto', 'min-content', '1fr'], [420, 0, 180])).toEqual(['minmax(420px, auto)', 'min-content', 'minmax(180px, 1fr)'])
		expect(reserve(['auto'], [])).toEqual(['auto'])
	})
	it('remembers numbers only, by cards, sizes and window width', () => {
		localStorage.clear()
		const [row] = packRows(items('sss'), 3)
		const key = rowKey(row!, id)
		expect(rowKey(packRows(items('ssm'), 3)[0]!, id)).not.toBe(key)
		rememberRows({ [key]: [426] })
		expect(recallRow(key, 1)).toEqual([426])
		expect(recallRow(key, 2)).toBeNull()
		expect(localStorage.getItem('nxe-rows')).toMatch(/^\{"[a-z0-9]+":\[426\]\}$/)
	})
	it('survives broken storage and forgets the oldest rows', () => {
		localStorage.setItem('nxe-rows', '{"a":["x"],"b":[-1]')
		expect(recallRow('a', 1)).toBeNull()
		localStorage.setItem('nxe-rows', '{"a":["x"],"b":[-1]}')
		expect([recallRow('a', 1), recallRow('b', 1)]).toEqual([null, null])
		rememberRows(Object.fromEntries(Array.from({ length: 100 }, (_, i) => ['k' + i, [i]])))
		expect([recallRow('k0', 1), recallRow('k99', 1)]).toEqual([null, [99]])
	})
	it('guesses for rows never seen, two tracks for stacked cards', () => {
		expect(guess(packRows(items('mhs'), 3)[0]!)).toHaveLength(2)
		expect(guess(packRows(items('sss'), 3)[0]!)).toHaveLength(1)
	})
	it('a card loads as long as it says so or is empty', () => {
		const card = document.createElement('div')
		const body = card.appendChild(document.createElement('div'))
		body.className = 'panel--content'
		expect(isLoading(card)).toBe(true)
		body.textContent = 'Milk'
		expect(isLoading(card)).toBe(false)
		body.appendChild(document.createElement('span')).className = 'loading-icon'
		expect(isLoading(card)).toBe(true)
	})
})

describe('widgets in the header', () => {
	const T = 'nxenhancer-today'
	it('a place in the header wins over the size, which stays for the way back', () => {
		setPlaces({ [T]: 'header', 'nxenhancer-capture': 'card' }, [])
		expect([sizeOf(T, { [T]: 'l' }), sizeOf('nxenhancer-capture', {})]).toEqual(['t', 's'])
		expect(sizesFor(T)).toEqual(['t', 's', 'm', 'l'])
		setPlaces({ [T]: 'card' }, [])
		expect(sizeOf(T, { [T]: 'l' })).toBe('l')
	})
	it('a locked place is the only one offered; without the header all are cards', () => {
		setPlaces({ [T]: 'header' }, ['today_place'])
		expect(sizesFor(T)).toEqual(['t'])
		setPlaces({ [T]: 'card' }, ['today_place'])
		expect(sizesFor(T)).toEqual(['s', 'm', 'l'])
		setPlaces({}, [])
		expect([sizeOf(T, {}), sizesFor(T).includes('t')]).toEqual(['m', false])
	})
	it('moves the content with the extras of its head and brings both back', () => {
		document.body.innerHTML = `<div id="app-dashboard"><div class="nxe-hero__slot" data-for="${T}"></div><div class="panels"><div class="panel"><div class="panel--header"><h2>Today</h2><div class="nxe-ph"></div></div><div class="panel--content"><div data-nxe-widget="${T}">day</div></div></div></div></div>`
		const $ = (s: string) => document.querySelector<HTMLElement>(s)
		const run = (place: 'card' | 'header') => {
			setPlaces({ [T]: place }, [])
			markPanels({})
			fillHead($('#app-dashboard')!)
		}
		run('header')
		expect($('.nxe-hero__slot > [data-nxe-widget]')?.textContent).toBe('day')
		expect($('.nxe-hero__slot > .nxe-ph')).not.toBeNull()
		expect($('.nxe-hero__slot')!.getAttribute('aria-label')).toBe('Today')
		run('header')
		expect(document.querySelectorAll('[data-nxe-widget]')).toHaveLength(1)
		run('card')
		expect($('.panel--content > [data-nxe-widget]')).not.toBeNull()
		expect($('.panel--header > .nxe-ph')).not.toBeNull()
		expect($('.nxe-hero__slot')!.outerHTML).toBe(`<div class="nxe-hero__slot" data-for="${T}"></div>`)
		run('header')
		$('.panel')!.remove() // taken off the page in Nextcloud's own dialog
		fillHead($('#app-dashboard')!)
		expect($('.nxe-hero__slot')!.childElementCount).toBe(0)
		setPlaces({}, [])
	})
})

describe('invitations', () => {
	const ics = 'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:1\r\nORGANIZER;CN=Bob:mailto:bob@example.org\r\nATTENDEE;CN=Erika;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:Erika@example.org\r\nATTENDEE;PARTSTAT=NEEDS-ACTION:mailto:carl@example.org\r\nEND:VEVENT\r\nEND:VCALENDAR'
	it('accepts only for the person, leaves others untouched', () => {
		const out = accepted(ics, ['erika@example.org'])
		expect(out).toContain('ATTENDEE;CN=Erika;PARTSTAT=ACCEPTED:mailto:Erika@example.org')
		expect(out).toContain('ATTENDEE;PARTSTAT=NEEDS-ACTION:mailto:carl@example.org')
		expect(out).not.toContain('RSVP=TRUE')
	})
})

describe('admin log', () => {
	it('bundles messages that differ only in numbers, ids and paths', () => {
		expect(logKey('Job 123 failed for /data/a/b')).toBe(logKey('Job 456 failed for /data/c'))
		expect(logKey('Job 1 failed')).not.toBe(logKey('Upload 1 failed'))
	})
	it('counts failed logins by name and address', () => {
		const e = (m: string) => ({ level: 2, app: 'core', message: m, time: new Date() })
		const r = failedLogins([e("Login failed: 'bob' (Remote IP: '10.0.0.1')"), e("Login failed: 'bob' (Remote IP: '10.0.0.2')"), e('other')])
		expect(r).toEqual({ count: 2, addresses: 2, top: ['bob (2×)'] })
	})
})
