import { describe, expect, it } from 'vitest'
import { calendarObject, completeTodo, component, date, escapeText, fold, parseLine, prop, text, unfold } from '@/widgets/today/ics'

const EVENT = 'BEGIN:VCALENDAR\r\nBEGIN:VTIMEZONE\r\nTZID:Europe/Berlin\r\nBEGIN:STANDARD\r\nDTSTART:19701025T030000\r\nEND:STANDARD\r\nEND:VTIMEZONE\r\nBEGIN:VEVENT\r\nUID:1\r\nSUMMARY:Team\\, Kaffee\r\n and cake\r\nDTSTART;TZID=Europe/Berlin:20261215T093000\r\nDTEND;TZID=Europe/Berlin:20261215T103000\r\nBEGIN:VALARM\r\nSUMMARY:alarm\r\nEND:VALARM\r\nEND:VEVENT\r\nEND:VCALENDAR'

describe('ics', () => {
	it('unfolds and reads the top-level properties only', () => {
		const p = component(EVENT, 'VEVENT')!
		expect(text(prop(p, 'SUMMARY')?.value)).toBe('Team, Kaffeeand cake')
		expect(p.filter((x) => x.name === 'SUMMARY')).toHaveLength(1)
		expect(prop(p, 'DTSTART')?.params.TZID).toBe('Europe/Berlin')
	})
	it('parses quoted parameters with colons', () => {
		const l = parseLine('ATTENDEE;CN="Doe: Jane";ROLE=REQ:mailto:j@example.org')!
		expect(l.params.CN).toBe('Doe: Jane')
		expect(l.value).toBe('mailto:j@example.org')
	})
	it('reads dates, date-times and UTC', () => {
		expect(date(parseLine('DTSTART;VALUE=DATE:20261224')!)).toEqual({ date: new Date(2026, 11, 24), allDay: true })
		expect(date(parseLine('DTSTART:20261224T120000Z')!)!.date.toISOString()).toBe('2026-12-24T12:00:00.000Z')
		expect(date(parseLine('DTSTART:garbage')!)).toBeNull()
	})
	it('escapes text so nothing can add properties', () => {
		const obj = calendarObject('VTODO', ['SUMMARY:' + escapeText('a\r\nEND:VTODO\r\nBEGIN:VEVENT;x,y\\')])
		const p = component(obj, 'VTODO')!
		expect(p.map((x) => x.name)).toEqual(['SUMMARY'])
		expect(text(prop(p, 'SUMMARY')!.value)).toBe('a\nEND:VTODO\nBEGIN:VEVENT;x,y\\')
		// RFC 5545 3.3.11: semicolon, comma and backslash are escaped in TEXT values
		expect(escapeText('Dentist; Dr. Meier, room 2\\')).toBe('Dentist\\; Dr. Meier\\, room 2\\\\')
	})
	it('folds long lines at 75 octets without splitting characters', () => {
		const f = fold('SUMMARY:' + 'ä'.repeat(80))
		for (const line of f.split('\r\n')) {
			expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
		}
		expect(unfold(f)).toBe('SUMMARY:' + 'ä'.repeat(80))
	})
	it('completes a task and keeps the rest', () => {
		const done = completeTodo('BEGIN:VCALENDAR\r\nBEGIN:VTODO\r\nUID:x\r\nSTATUS:NEEDS-ACTION\r\nPERCENT-COMPLETE:20\r\nSUMMARY:Milch\r\nEND:VTODO\r\nEND:VCALENDAR', new Date(Date.UTC(2026, 11, 15, 8)))
		const p = component(done, 'VTODO')!
		expect(prop(p, 'STATUS')?.value).toBe('COMPLETED')
		expect(prop(p, 'COMPLETED')?.value).toBe('20261215T080000Z')
		expect(prop(p, 'PERCENT-COMPLETE')?.value).toBe('100')
		expect(prop(p, 'SUMMARY')?.value).toBe('Milch')
		expect(p.filter((x) => x.name === 'STATUS')).toHaveLength(1)
	})
})
