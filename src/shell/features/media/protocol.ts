/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { safeUrl } from '@/shared/url'

export const CHANNEL = 'nxenhancer-media'
export const ALIVE_MS = 150_000

export type Command = 'toggle' | 'previoustrack' | 'nexttrack' | 'stop'
export const COMMANDS: readonly Command[] = ['toggle', 'previoustrack', 'nexttrack', 'stop']

export interface MediaState {
	host: string
	app: string | null
	title: string
	artist: string
	album: string
	art: string
	playing: boolean
	canPrev: boolean
	canNext: boolean
	/** position and length in seconds, 0 if unknown (e.g. a radio stream) */
	pos: number
	dur: number
}

export type Message =
	| { t: 'state', state: MediaState }
	| { t: 'gone', host: string }
	| { t: 'ping' }
	| { t: 'cmd', host: string, c: Command }
	/** this page started playing at `at`: the others pause, one playback at a time */
	| { t: 'claim', host: string, at: number }
	/** the person logged out: every page stops */
	| { t: 'logout' }

const sec = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0)
const str = (v: unknown, max = 300): string => (typeof v === 'string' ? v.slice(0, max) : '')

/**
 * Validates a message from the channel; anything unexpected is dropped.
 *
 * @param data
 */
export function parse(data: unknown): Message | null {
	if (!data || typeof data !== 'object') {
		return null
	}
	const m = data as Record<string, unknown>
	switch (m.t) {
		case 'ping':
			return { t: 'ping' }
		case 'logout':
			return { t: 'logout' }
		case 'claim':
			return typeof m.host === 'string' && typeof m.at === 'number' && Number.isFinite(m.at) ? { t: 'claim', host: str(m.host, 64), at: m.at } : null
		case 'gone':
			return typeof m.host === 'string' ? { t: 'gone', host: str(m.host, 64) } : null
		case 'cmd':
			return typeof m.host === 'string' && COMMANDS.includes(m.c as Command) ? { t: 'cmd', host: str(m.host, 64), c: m.c as Command } : null
		case 'state': {
			const s = m.state as Record<string, unknown> | undefined
			if (!s || typeof s.host !== 'string') {
				return null
			}
			return {
				t: 'state',
				state: {
					host: str(s.host, 64),
					app: typeof s.app === 'string' && /^[a-z0-9_.-]{1,64}$/.test(s.app) ? s.app : null,
					title: str(s.title),
					artist: str(s.artist),
					album: str(s.album),
					art: safeUrl(s.art, true) ?? '',
					playing: s.playing === true,
					canPrev: s.canPrev === true,
					canNext: s.canNext === true,
					pos: sec(s.pos),
					dur: sec(s.dur),
				},
			}
		}
		default:
			return null
	}
}
