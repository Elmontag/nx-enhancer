/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * Minimal iCalendar reading and writing for what the widgets need. Recurrences are
 * expanded by the server (CalDAV <expand>), so instances arrive as plain UTC times.
 */

export interface IcsProp { name: string, params: Record<string, string>, value: string }

/**
 *
 * @param text
 */
export function unfold(text: string): string {
	return text.replace(/\r?\n[ \t]/g, '')
}

/**
 * Content lines of the first component with the given name.
 *
 * @param text
 * @param name
 */
export function component(text: string, name: string): IcsProp[] | null {
	return components(text, name)[0] ?? null
}

/**
 *
 * @param text
 * @param name
 */
export function components(text: string, name: string): IcsProp[][] {
	const out: IcsProp[][] = []
	let cur: IcsProp[] | null = null
	let depth = 0
	for (const line of unfold(text).split(/\r?\n/)) {
		if (line === 'BEGIN:' + name) {
			cur = []
			depth = 0
			continue
		}
		if (!cur) {
			continue
		}
		if (line.startsWith('BEGIN:')) {
			depth++
		} else if (line.startsWith('END:')) {
			if (depth === 0 && line === 'END:' + name) {
				out.push(cur)
				cur = null
				continue
			}
			depth--
		} else if (depth === 0) {
			const p = parseLine(line)
			if (p) {
				cur.push(p)
			}
		}
	}
	return out
}

/**
 *
 * @param line
 */
export function parseLine(line: string): IcsProp | null {
	// name;param=value;param="quoted:value":value
	let i = 0
	let inQuote = false
	for (; i < line.length; i++) {
		const c = line[i]
		if (c === '"') {
			inQuote = !inQuote
		} else if (c === ':' && !inQuote) {
			break
		}
	}
	if (i >= line.length) {
		return null
	}
	const [name, ...rawParams] = line.slice(0, i).split(';')
	const params: Record<string, string> = {}
	for (const p of rawParams) {
		const eq = p.indexOf('=')
		if (eq > 0) {
			params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, '')
		}
	}
	return { name: (name ?? '').toUpperCase(), params, value: line.slice(i + 1) }
}

/**
 *
 * @param props
 * @param name
 */
export function prop(props: IcsProp[], name: string): IcsProp | undefined {
	return props.find((p) => p.name === name)
}

/**
 *
 * @param value
 */
export function text(value: string | undefined): string {
	return String(value ?? '').replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1')
}

/**
 *
 * @param s
 */
export function escapeText(s: string): string {
	return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
}

/**
 * DATE or DATE-TIME; floating and TZID times are read as local time (good enough for "today").
 *
 * @param p
 */
export function date(p: IcsProp | undefined): { date: Date, allDay: boolean } | null {
	if (!p) {
		return null
	}
	const v = p.value.trim()
	const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(v)
	if (!m) {
		return null
	}
	const [, y, mo, d, h, mi, s, z] = m
	if (h === undefined || p.params.VALUE === 'DATE') {
		return { date: new Date(+y!, +mo! - 1, +d!), allDay: true }
	}
	return { date: z ? new Date(Date.UTC(+y!, +mo! - 1, +d!, +h, +mi!, +s!)) : new Date(+y!, +mo! - 1, +d!, +h, +mi!, +s!), allDay: false }
}

const pad = (n: number) => String(n).padStart(2, '0')

/**
 *
 * @param d
 */
export function utcStamp(d: Date): string {
	return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`
}

/**
 *
 * @param d
 */
export function dateStamp(d: Date): string {
	return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`
}

/**
 * Time as it stands on the clock, for a property with TZID.
 *
 * @param d
 */
export function wallStamp(d: Date): string {
	return `${dateStamp(d)}T${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`
}

/**
 * Folds a content line to 75 octets as RFC 5545 requires.
 *
 * @param line
 */
export function fold(line: string): string {
	const enc = new TextEncoder()
	if (enc.encode(line).length <= 75) {
		return line
	}
	const parts: string[] = []
	let cur = ''
	for (const ch of line) {
		if (enc.encode(cur + ch).length > (parts.length ? 74 : 75)) {
			parts.push(cur)
			cur = ''
		}
		cur += ch
	}
	parts.push(cur)
	return parts.join('\r\n ')
}

/**
 *
 * @param comp
 * @param lines
 * @param zone lines of the VTIMEZONE the times refer to
 */
export function calendarObject(comp: 'VEVENT' | 'VTODO', lines: string[], zone: string[] = []): string {
	return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//NX Enhancer//EN', ...zone, 'BEGIN:' + comp, ...lines, 'END:' + comp, 'END:VCALENDAR', ''].map(fold).join('\r\n')
}

/**
 * Marks a VTODO in a full calendar object as completed.
 *
 * @param data
 * @param now
 */
export function completeTodo(data: string, now = new Date()): string {
	const stamp = utcStamp(now)
	return unfold(data).replace(/BEGIN:VTODO\r?\n([\s\S]*?)END:VTODO/, (_all, body: string) => {
		const kept = body.split(/\r?\n/).filter((l) => l && !/^(STATUS|COMPLETED|PERCENT-COMPLETE)[;:]/i.test(l))
		return ['BEGIN:VTODO', ...kept, 'STATUS:COMPLETED', 'COMPLETED:' + stamp, 'PERCENT-COMPLETE:100', 'END:VTODO'].join('\r\n')
	})
}
