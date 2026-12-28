/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

export interface Parsed {
	title: string
	/** start, or null when no date was recognised */
	at: Date | null
	/** end as typed: the moment, or the last day when only days count; null when none was typed */
	end: Date | null
	allDay: boolean
}

interface Day { date: Date, weekday: number | null, year: boolean, english: boolean }
interface Token { text: string, day?: Day, minutes?: number }

const WEEKDAYS: Array<[RegExp, number]> = [
	[/^(so|sonntag|sun|sunday)$/i, 0],
	[/^(mo|montag|mon|monday)$/i, 1],
	[/^(di|dienstag|tue|tues|tuesday)$/i, 2],
	[/^(mi|mittwoch|wed|wednesday)$/i, 3],
	[/^(do|donnerstag|thu|thur|thursday)$/i, 4],
	[/^(fr|freitag|fri|friday)$/i, 5],
	[/^(sa|samstag|sat|saturday)$/i, 6],
]
const ENGLISH = /^(today|tomorrow|mon|tues?|wed|thur?|fri|sat|sun|\p{L}+day)$/iu

// What was recognised is replaced by one private character each, numbered from here. The order of
// days, times and "to" can then be read with short patterns, and the rest is the title.
const FIRST_DAY = 0xE000
const FIRST_TIME = 0xE800
const D = '[\\uE000-\\uE7FF]'
const T = '[\\uE800-\\uEFFF]'
const TO = '\\s*(?:-|–|—|\\bbis\\b|\\bto\\b|\\buntil\\b|\\btill\\b)\\s*'
const LEAD_DAY = '(?:(?<![\\p{L}\\d])(?:am|on|vom|von|from|ab)\\s+)?'
const LEAD_TIME = '(?:(?<![\\p{L}\\d])(?:um|at|von|from|ab)\\s+)?'
const START = '(?<![\\p{L}\\d.:/-])'
const STOP = '(?![\\p{L}\\d:])'
const SUFFIX = 'uhr|h|am|pm|a\\.m\\.|p\\.m\\.'

/**
 * Reads days and times out of a short line, German or English:
 * "Zahnarzt morgen 15:30", "Team Friday 2-4pm", "Urlaub 24.12.-27.12.", "Report 2026-12-24 9 Uhr".
 * What was recognised is removed from the title. Ambiguous input simply stays text.
 *
 * @param input
 * @param now
 */
export function parseCapture(input: string, now = new Date()): Parsed {
	const base = new Date(now.getFullYear(), now.getMonth(), now.getDate())
	const tokens: Token[] = []
	const mark = (first: number, token: Token) => String.fromCharCode(first + tokens.push(token) - 1)
	const token = (c: string): Token => tokens[c.charCodeAt(0) - (c.charCodeAt(0) >= FIRST_TIME ? FIRST_TIME : FIRST_DAY)]!
	const time = (text: string, minutes: number) => mark(FIRST_TIME, { text, minutes })

	// private characters that were typed or pasted would be taken for ours
	let line = input.trim().replace(/[\uE000-\uEFFF]/g, '').replace(/\s+/g, ' ')
	const plain = line

	// Days. "24.-27.12." first, its first day has no month of its own
	line = line.replace(new RegExp(`${START}(\\d{1,2})\\.(\\s?[-–—]\\s?|\\sbis\\s|\\sto\\s)(?=\\d{1,2}\\.(\\d{1,2})\\.(\\d{4})?(?![\\p{L}\\d:]))`, 'giu'), (all, d, to, month, year) => {
		const day = readDate(+d, +month, year ? +year : null, base)
		return day ? mark(FIRST_DAY, { text: `${d}.`, day }) + to : all
	})
	line = line.replace(new RegExp('(?<![\\p{L}\\d.:/])(?:(\\d{4})-(\\d{2})-(\\d{2})|(\\d{1,2})\\.(\\d{1,2})\\.(\\d{4})?)(?![\\p{L}\\d:])', 'gu'), (all, y, m, d, d2, m2, y2) => {
		const day = y ? readDate(+d, +m, +y, base) : readDate(+d2, +m2, y2 ? +y2 : null, base)
		return day ? mark(FIRST_DAY, { text: all, day }) : all
	})
	line = line.replace(/(?<![\p{L}\d.:/])\p{L}+(?![\p{L}\d:/])/gu, (word) => {
		const day = readDayWord(word, base)
		return day ? mark(FIRST_DAY, { text: word, day }) : word
	})

	// Times. Spans first: one side may leave out what the other one says ("14-16 Uhr", "2-4pm")
	const clock = `(\\d{1,2})(?:([:.])(\\d{2}))?(?:\\s?(${SUFFIX}))?`
	line = line.replace(new RegExp(`${START}(?:(zwischen|between)\\s+)?${clock}(\\s*[-–—]\\s*|\\s+(?:bis|to|until|till|und|and)\\s+)${clock}${STOP}`, 'giu'), (all, between, h1, p1, m1, s1, to, h2, p2, m2, s2, offset: number, whole: string) => {
		if (/und|and/i.test(to) !== !!between || (s2 && germanAm(s2, whole.slice(offset + all.length), token))) {
			return all
		}
		const before = whole.slice(0, offset)
		const after = whole.slice(offset + all.length)
		const clear = p1 === ':' || p2 === ':' || !!s1 || !!s2
		// "tomorrow 14-16", "from 2 to 4 tomorrow": without "Uhr" or minutes only right beside a day
		const besideDay = new RegExp(`${D},?\\s*(?:(?:von|from)\\s+)?$`, 'iu').test(before) || (/(^|\s)(von|from)\s+$/i.test(before) && new RegExp(`^\\s*${D}`, 'u').test(after))
		if (!clear && !(besideDay && !p1 && !p2 && /^\s*($|[\uE000-\uE7FF,])/.test(after))) {
			return all
		}
		// "14:00 - 2 questions": a lone number after a spaced dash is text
		if (!p2 && !s2 && /\s[-–—]\s/.test(to)) {
			return all
		}
		const span = readSpan([+h1, +(m1 ?? 0), s1], [+h2, +(m2 ?? 0), s2])
		return span ? time(all.slice(0, all.length - 1), span[0]) + '-' + time(all.slice(-1), span[1]) : all
	})
	line = line.replace(new RegExp(`${START}${clock}${STOP}`, 'giu'), (all, h, point, m, suffix, offset: number, whole: string) => {
		const rest = whole.slice(offset + all.length)
		if (suffix && germanAm(suffix, rest, token)) {
			return all
		}
		// "2h" is rather how long something takes, "15.30" alone could be anything
		if ((!suffix && point !== ':') || (/^h$/i.test(suffix ?? '') && !/\sh$/i.test(all) && !point)) {
			return all
		}
		const minutes = readTime(+h, +(m ?? 0), suffix)
		return minutes === null ? all : time(all, minutes)
	})

	let from: Date | null = null
	let to: Date | null = null
	let start: number | null = null
	let stop: number | null = null

	// "Monday 9:00 to Wednesday 17:00", "24.12.-27.12."
	line = line.replace(new RegExp(`${LEAD_DAY}(${D})(?:,?\\s*${LEAD_TIME}(${T}))?${TO}(${D})(?:,?\\s*${LEAD_TIME}(${T}))?`, 'iu'), (all, d1, t1, d2, t2) => {
		const days = readDays(token(d1).day!, token(d2).day!, base)
		if (!days) {
			return all
		}
		[from, to] = days
		if (t1 && t2) {
			start = token(t1).minutes!
			stop = token(t2).minutes!
			return ' '
		}
		// one time for several days could mean either end: it stays in the title
		return ' ' + (t1 ?? t2 ?? '') + ' '
	})
	if (!to) {
		line = line.replace(new RegExp(`${LEAD_TIME}(${T})-(${T})`, 'iu'), (_, t1, t2) => {
			start = token(t1).minutes!
			stop = token(t2).minutes!
			return ' '
		})
		line = line.replace(new RegExp(`${LEAD_DAY}(${D})`, 'giu'), (all, d) => {
			const day = token(d).day!
			// "Friday, 18.12.": the date counts; a day of the week after it is text
			if (from && day.weekday !== null) {
				return all
			}
			from = day.date
			return ' '
		})
		if (start === null) {
			line = line.replace(new RegExp(`${LEAD_TIME}(${T})`, 'giu'), (_, t) => {
				start = token(t).minutes!
				return ' '
			})
		}
	}
	if (start !== null && !from) {
		// a time that has passed today means tomorrow
		const last = stop === null ? start : stop <= start ? stop + 1440 : stop
		from = last <= now.getHours() * 60 + now.getMinutes() ? addDays(base, 1) : base
	}
	if (!from) {
		return { title: input.trim(), at: null, end: null, allDay: false }
	}
	const title = line.replace(/[\uE000-\uEFFF]/g, (c) => token(c).text).replace(/\s+/g, ' ').replace(/\s+([,;])/g, '$1').replace(/^[\s,;]+|[\s,;]+$/g, '') || plain
	if (start === null) {
		return { title, at: from, end: to, allDay: true }
	}
	const at = atMinutes(from, start)
	let end = stop === null ? null : atMinutes(to ?? from, stop)
	if (end && end <= at) {
		// "22-2 Uhr" ends on the next day
		end = to ? null : atMinutes(addDays(from, 1), stop!)
	}
	return { title, at, end, allDay: false }
}

/**
 * "Raum 3 am Montag": before a day, "am" is the German word, unless the day is named in English.
 *
 * @param suffix what stands behind the number
 * @param rest the line after it
 * @param token gives the token of a mark
 */
function germanAm(suffix: string, rest: string, token: (c: string) => Token): boolean {
	const next = /^\s*([\uE000-\uE7FF])/.exec(rest)
	return /^am$/i.test(suffix) && !!next && !token(next[1]!).day!.english
}

/**
 * Minutes since midnight, or null if there is no such time.
 *
 * @param h hour as typed
 * @param m minute
 * @param suffix Uhr, am, pm …
 */
function readTime(h: number, m: number, suffix?: string): number | null {
	const half = /^([ap])/i.exec(suffix ?? '')?.[1]?.toLowerCase()
	if (m > 59 || h > 24 || (h === 24 && m > 0) || (half && h === 0)) {
		return null
	}
	return (half && h <= 12 ? (h % 12) + (half === 'p' ? 12 : 0) : h) * 60 + m
}

type Typed = [hour: number, minute: number, suffix?: string]
/**
 * Both ends of a span in minutes since midnight. An end without am/pm takes it from the other one.
 *
 * @param a start
 * @param b end
 */
function readSpan(a: Typed, b: Typed): [number, number] | null {
	const half = (s?: string) => /^[ap]/i.test(s ?? '')
	let start = readTime(...a)
	let end = readTime(...b)
	if (start === null || end === null) {
		return null
	}
	if (half(b[2]) && !half(a[2]) && a[0] <= 12) {
		const same = readTime(a[0], a[1], b[2])
		start = same !== null && same < end ? same : start % 720
	} else if (half(a[2]) && !half(b[2]) && b[0] <= 12) {
		end = end % 720 + (end % 720 > start ? 0 : 720)
	}
	return start === end ? null : [start, end]
}

/**
 * A date as typed; without a year the next one there is.
 *
 * @param d day
 * @param m month
 * @param y year, or null
 * @param base today
 */
function readDate(d: number, m: number, y: number | null, base: Date): Day | null {
	let date = new Date(y ?? base.getFullYear(), m - 1, d)
	if (y === null && date < base) {
		date = new Date(base.getFullYear() + 1, m - 1, d)
	}
	return date.getDate() === d && date.getMonth() === m - 1 ? { date, weekday: null, year: y !== null, english: false } : null
}

/**
 * Today, tomorrow and the days of the week.
 *
 * @param word
 * @param base today
 */
function readDayWord(word: string, base: Date): Day | null {
	const english = ENGLISH.test(word)
	const near = [/^(heute|today)$/i, /^(morgen|tomorrow)$/i, /^(übermorgen|uebermorgen)$/i].findIndex((re) => re.test(word))
	if (near >= 0) {
		return { date: addDays(base, near), weekday: null, year: true, english }
	}
	const weekday = WEEKDAYS.find(([re]) => re.test(word))?.[1]
	return weekday === undefined ? null : { date: addDays(base, (weekday - base.getDay() + 7) % 7 || 7), weekday, year: true, english }
}

/**
 * First and last day of a span, or null if the last one is not after the first.
 *
 * @param a first day
 * @param b last day
 * @param base today
 */
function readDays(a: Day, b: Day, base: Date): [Date, Date] | null {
	let from = a.date
	let to = b.date
	const year = (d: Date, y: number) => new Date(y, d.getMonth(), d.getDate())
	if (b.weekday !== null) {
		to = addDays(from, (b.weekday - from.getDay() + 7) % 7)
	} else if (!a.year && b.year) {
		// "24.12.-27.12.2027": the year counts for both
		from = year(from, to.getFullYear())
		from = from > to ? year(from, to.getFullYear() - 1) : from
	} else if (!b.year) {
		to = year(to, from.getFullYear())
		to = to < from ? year(to, from.getFullYear() + 1) : to
		// it has begun but is not over yet
		if (!a.year && year(to, to.getFullYear() - 1) >= base) {
			from = year(from, from.getFullYear() - 1)
			to = year(to, to.getFullYear() - 1)
		}
	}
	return to > from ? [from, to] : null
}

/**
 *
 * @param d
 * @param n
 */
function addDays(d: Date, n: number): Date {
	return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
}

/**
 *
 * @param d day
 * @param minutes since midnight
 */
function atMinutes(d: Date, minutes: number): Date {
	return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, minutes)
}

/**
 * The time of an entry for its hint: a day or a moment, with its end if one was typed.
 *
 * @param p what was read
 * @param locale
 * @param due only the end counts, for what is due and not an appointment
 */
export function describe(p: Parsed, locale: string | undefined, due = false): string {
	if (!p.at) {
		return ''
	}
	const f = new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short', ...(p.allDay ? {} : { hour: '2-digit', minute: '2-digit' }) })
	return p.end && !due ? f.formatRange(p.at, p.end) : f.format(p.end ?? p.at)
}
