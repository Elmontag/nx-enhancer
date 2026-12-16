/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

export interface Parsed { title: string, at: Date | null, allDay: boolean }

const WEEKDAYS: Array<[RegExp, number]> = [
	[/^(so|sonntag|sun|sunday)$/i, 0],
	[/^(mo|montag|mon|monday)$/i, 1],
	[/^(di|dienstag|tue|tues|tuesday)$/i, 2],
	[/^(mi|mittwoch|wed|wednesday)$/i, 3],
	[/^(do|donnerstag|thu|thur|thursday)$/i, 4],
	[/^(fr|freitag|fri|friday)$/i, 5],
	[/^(sa|samstag|sat|saturday)$/i, 6],
]

/**
 * Reads a date and time out of a short line, German or English:
 * "Zahnarzt morgen 15:30", "call Anna tomorrow 3pm", "Steuer 24.12.", "Report 2026-12-24 9 Uhr".
 * What was recognised is removed from the title. Ambiguous input simply stays text.
 *
 * @param input
 * @param now
 */
export function parseCapture(input: string, now = new Date()): Parsed {
	const words = input.trim().split(/\s+/).filter(Boolean)
	let day: Date | null = null
	let hour: number | null = null
	let minute = 0
	const keep: string[] = []
	const base = new Date(now.getFullYear(), now.getMonth(), now.getDate())
	for (let i = 0; i < words.length; i++) {
		const w = words[i]!
		const lw = w.toLowerCase().replace(/[,.]$/, '')
		let m: RegExpExecArray | null
		if (/^(heute|today)$/.test(lw)) {
			day = base
		} else if (/^(morgen|tomorrow)$/.test(lw)) {
			day = addDays(base, 1)
		} else if (/^(übermorgen|uebermorgen)$/.test(lw)) {
			day = addDays(base, 2)
		} else if (WEEKDAYS.some(([re]) => re.test(lw)) && (day === null)) {
			const wd = WEEKDAYS.find(([re]) => re.test(lw))![1]
			const diff = (wd - base.getDay() + 7) % 7 || 7
			day = addDays(base, diff)
		} else if ((m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})?$/.exec(w))) {
			const y = m[3] ? +m[3] : now.getFullYear()
			let d = new Date(y, +m[2]! - 1, +m[1]!)
			if (!m[3] && d < base) {
				d = new Date(y + 1, +m[2]! - 1, +m[1]!)
			}
			if (validDate(d, +m[1]!, +m[2]!)) {
				day = d
			} else {
				keep.push(w)
			}
		} else if ((m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(w))) {
			const d = new Date(+m[1]!, +m[2]! - 1, +m[3]!)
			if (validDate(d, +m[3]!, +m[2]!)) {
				day = d
			} else {
				keep.push(w)
			}
		} else if ((m = /^(\d{1,2})(?::(\d{2}))?(am|pm)$/i.exec(lw)) && +m[1]! <= 12) {
			hour = (+m[1]! % 12) + (m[3]!.toLowerCase() === 'pm' ? 12 : 0)
			minute = m[2] ? +m[2] : 0
		} else if ((m = /^(\d{1,2}):(\d{2})$/.exec(lw)) && +m[1]! < 24 && +m[2]! < 60) {
			hour = +m[1]!
			minute = +m[2]!
			if (keep[keep.length - 1]?.toLowerCase() === 'um' || keep[keep.length - 1]?.toLowerCase() === 'at') {
				keep.pop()
			}
		} else if ((m = /^(\d{1,2})$/.exec(lw)) && /^(uhr|h)$/i.test(words[i + 1] ?? '') && +m[1]! < 24) {
			hour = +m[1]!
			minute = 0
			i++
			if (keep[keep.length - 1]?.toLowerCase() === 'um') {
				keep.pop()
			}
		} else {
			keep.push(w)
		}
	}
	if (hour !== null && !day) {
		day = base
		// a time that has passed today means tomorrow
		if (hour * 60 + minute <= now.getHours() * 60 + now.getMinutes()) {
			day = addDays(base, 1)
		}
	}
	if (!day) {
		return { title: input.trim(), at: null, allDay: false }
	}
	const at = new Date(day)
	if (hour !== null) {
		at.setHours(hour, minute, 0, 0)
	}
	return { title: keep.join(' ').trim() || input.trim(), at, allDay: hour === null }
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
 * @param d
 * @param day
 * @param month
 */
function validDate(d: Date, day: number, month: number): boolean {
	return d.getDate() === day && d.getMonth() === month - 1
}
