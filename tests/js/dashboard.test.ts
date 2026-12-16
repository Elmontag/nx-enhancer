import { describe, expect, it } from 'vitest'
import { columnsFor, packRows, place } from '@/shell/features/dashboard/grid'
import { sizeOf, sizesFor } from '@/shell/features/dashboard/panels'
import { candidate } from '@/shell/features/dashboard/tools'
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

describe('header tools', () => {
	it('never overwrites an upload: numbered names', () => {
		expect(candidate('Bericht.pdf', 0)).toBe('Bericht.pdf')
		expect(candidate('Bericht.pdf', 1)).toBe('Bericht (2).pdf')
		expect(candidate('README', 2)).toBe('README (3)')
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
