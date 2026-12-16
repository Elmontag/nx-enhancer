import { describe, expect, it } from 'vitest'
import { parseCapture } from '@/widgets/capture/parse'

// Tuesday, 15 Dec 2026, 10:00
const NOW = new Date(2026, 11, 15, 10, 0)

describe('quick capture parsing', () => {
	it.each([
		['Zahnarzt morgen 15:30', 'Zahnarzt', new Date(2026, 11, 16, 15, 30), false],
		['call Anna tomorrow 3pm', 'call Anna', new Date(2026, 11, 16, 15, 0), false],
		['Steuer 24.12.', 'Steuer', new Date(2026, 11, 24), true],
		['Report 2027-01-08 um 9 Uhr', 'Report', new Date(2027, 0, 8, 9, 0), false],
		['Elternabend Freitag 19:00', 'Elternabend', new Date(2026, 11, 18, 19, 0), false],
		['Müll raus 8:00', 'Müll raus', new Date(2026, 11, 16, 8, 0), false],
		['Geburtstag 3.1.', 'Geburtstag', new Date(2027, 0, 3), true],
	])('%s', (input, title, at, allDay) => {
		const p = parseCapture(input, NOW)
		expect(p.title).toBe(title)
		expect(p.at).toEqual(at)
		expect(p.allDay).toBe(allDay)
	})
	it('leaves plain text and impossible dates alone', () => {
		expect(parseCapture('Milch kaufen', NOW)).toEqual({ title: 'Milch kaufen', at: null, allDay: false })
		expect(parseCapture('Version 31.2. testen', NOW).at).toBeNull()
		expect(parseCapture('Raum 25:99', NOW).at).toBeNull()
	})
	it('keeps the text when only a date was typed', () => {
		expect(parseCapture('morgen', NOW).title).toBe('morgen')
	})
})
