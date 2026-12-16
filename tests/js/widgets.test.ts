import { describe, expect, it } from 'vitest'
import { fileName } from '@/widgets/continue/files'
import { toNotice } from '@/widgets/inbox/notifications'

describe('notifications', () => {
	it('keeps only same-origin actions with known methods', () => {
		const n = toNotice({
			notification_id: 7,
			app: 'spreed',
			subject: 'Hi',
			message: '',
			link: 'https://evil.example/',
			icon: 'https://evil.example/i.svg',
			datetime: '2026-12-15T10:00:00+00:00',
			actions: [
				{ label: 'Accept', link: '/ocs/v2.php/apps/x/accept', type: 'POST', primary: true },
				{ label: 'Steal', link: 'https://evil.example/steal', type: 'POST' },
				{ label: 'Run', link: 'javascript:alert(1)', type: 'WEB' },
				{ label: 'Weird', link: '/x', type: 'TRACE' },
			],
		})!
		expect(n.actions.map((a) => a.label)).toEqual(['Accept'])
		expect(n.icon).toBeNull()
		expect(n.link).toBe('https://evil.example/') // external links open as links, never as actions
	})
	it('rejects entries without id', () => {
		expect(toNotice({ subject: 'x' })).toBeNull()
	})
})

describe('file names', () => {
	it.each([
		['Bericht', '.docx', 'Bericht.docx'],
		['bericht.DOCX', '.docx', 'bericht.DOCX'],
		['  Plan   Q1 ', '.xlsx', 'Plan Q1.xlsx'],
	])('%s → %s', (input, ext, out) => expect(fileName(input, ext)).toBe(out))
	it.each(['', '../x', 'a/b', 'a\\b', '..', 'x'.repeat(201), 'a\0b'])('rejects %j', (input) => expect(fileName(input, '.md')).toBeNull())
})

describe('widget registration', () => {
	it('registers only the widgets the server offers this person', async () => {
		const { register } = await import('@/widgets/main')
		const ids: string[] = []
		register({ register: (id) => ids.push(id) }, new Set(['nxenhancer-today', 'nxenhancer-inbox', 'calendar']))
		expect(ids).toEqual(['nxenhancer-today', 'nxenhancer-inbox'])
	})
})
