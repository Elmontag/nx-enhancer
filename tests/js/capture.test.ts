import { describe, expect, it } from 'vitest'
import { describe as describeEntry, parseCapture } from '@/widgets/capture/parse'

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
		expect(parseCapture('Milch kaufen', NOW)).toEqual({ title: 'Milch kaufen', at: null, end: null, allDay: false })
		expect(parseCapture('Version 31.2. testen', NOW).at).toBeNull()
		expect(parseCapture('Raum 25:99', NOW).at).toBeNull()
	})
	it('keeps the text when only a date was typed', () => {
		expect(parseCapture('morgen', NOW).title).toBe('morgen')
	})

	const d = (day: number, h = 0, m = 0, month = 11, year = 2026) => new Date(year, month, day, h, m)
	it.each([
		// a start alone: every usual way to write it
		['Zahnarzt morgen 15:30 Uhr', 'Zahnarzt', d(16, 15, 30), null, false],
		['Zahnarzt morgen um 15.30 Uhr', 'Zahnarzt', d(16, 15, 30), null, false],
		['Zahnarzt am Freitag, 18.12. 9 Uhr', 'Zahnarzt', d(18, 9), null, false],
		['Dentist tomorrow 3:30 pm', 'Dentist', d(16, 15, 30), null, false],
		['Dentist tomorrow at 4 pm', 'Dentist', d(16, 16), null, false],
		['Call 3 am tomorrow', 'Call', d(16, 3), null, false],
		// from – to
		['Team morgen 14-16 Uhr', 'Team', d(16, 14), d(16, 16), false],
		['Team morgen 14:00–15:30', 'Team', d(16, 14), d(16, 15, 30), false],
		['Team morgen 14:00 - 15:30 Uhr', 'Team', d(16, 14), d(16, 15, 30), false],
		['Team morgen von 14 bis 16 Uhr', 'Team', d(16, 14), d(16, 16), false],
		['Team morgen 14 Uhr bis 16 Uhr', 'Team', d(16, 14), d(16, 16), false],
		['Team zwischen 14 und 16 Uhr morgen', 'Team', d(16, 14), d(16, 16), false],
		['Team morgen 14-16', 'Team', d(16, 14), d(16, 16), false],
		['Team von 14 bis 16 morgen', 'Team', d(16, 14), d(16, 16), false],
		['Team tomorrow 2-4pm', 'Team', d(16, 14), d(16, 16), false],
		['Team tomorrow 11-1 pm', 'Team', d(16, 11), d(16, 13), false],
		['Team tomorrow from 11am to 1', 'Team', d(16, 11), d(16, 13), false],
		['Nachtdienst morgen 22-6 Uhr', 'Nachtdienst', d(16, 22), d(17, 6), false],
		['Feier morgen 20-24 Uhr', 'Feier', d(16, 20), d(17), false],
		['Team 9-11 Uhr', 'Team', d(15, 9), d(15, 11), false],
		// several days
		['Urlaub 24.12.-27.12.', 'Urlaub', d(24), d(27), true],
		['Urlaub 24.-27.12.', 'Urlaub', d(24), d(27), true],
		['Urlaub vom 28.12. bis 3.1.', 'Urlaub', d(28), d(3, 0, 0, 0, 2027), true],
		['Urlaub 10.12.-20.12.', 'Urlaub', d(10), d(20), true],
		['Urlaub 24.12.-27.12.2027', 'Urlaub', d(24, 0, 0, 11, 2027), d(27, 0, 0, 11, 2027), true],
		['Trip 2027-01-08 to 2027-01-10', 'Trip', d(8, 0, 0, 0, 2027), d(10, 0, 0, 0, 2027), true],
		['Messe Montag bis Mittwoch', 'Messe', d(21), d(23), true],
		['Messe Freitag 9:00 bis Sonntag 17:00', 'Messe', d(18, 9), d(20, 17), false],
	])('%s: start and end', (input, title, at, end, allDay) => {
		expect(parseCapture(input, NOW)).toEqual({ title, at, end, allDay })
	})
	it.each([
		['Kapitel 3-4 lesen morgen', 'Kapitel 3-4 lesen', true],
		['Raum 3 am Montag', 'Raum 3', true],
		['Fokus 2h morgen', 'Fokus 2h', true],
		['Zahnarzt morgen 14:00 - 2 Fragen', 'Zahnarzt - 2 Fragen', false],
		['Version 15.30 testen morgen', 'Version 15.30 testen', true],
		['Messe Montag bis Mittwoch 9:00', 'Messe 9:00', true],
	])('%s: what is no time stays in the title', (input, title, allDay) => {
		const p = parseCapture(input, NOW)
		expect(p.title).toBe(title)
		expect(p.allDay).toBe(allDay)
	})
	it('says what will be saved', () => {
		expect(describeEntry(parseCapture('Team morgen 14-16 Uhr', NOW), 'de')).toMatch(/16\. Dez.*14:00.*16:00/)
		expect(describeEntry(parseCapture('Bericht morgen 14-16 Uhr', NOW), 'de', true)).not.toContain('14:00')
	})
})
