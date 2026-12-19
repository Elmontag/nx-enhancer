/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { Peer } from './peers'
import type { Command, MediaState, Message } from './protocol'

import { computed, reactive } from 'vue'
import { pick } from './peers'
import { ALIVE_MS, CHANNEL, parse } from './protocol'
import { installMediaHooks, localIsLive, onMediaChange, pauseLocal, readLocal, runCommand } from './session'

/**
 * Shares the playback state between all pages of this cloud in the browser
 * (other tabs and the stage frame) over a same-origin BroadcastChannel.
 */
const hostId = Math.random().toString(36).slice(2, 12)

export const media = reactive({
	/** the playback to show and control (possibly of this page), see peers.ts */
	current: null as MediaState | null,
	seen: 0,
	/** this page plays or has paused media loaded */
	localLoaded: false,
	localPlaying: false,
	/** playback the person ended; stays hidden until it plays again */
	ended: null as string | null,
	now: Date.now(),
})
const peers = new Map<string, Peer>()
const ENDED_KEY = 'nxe-media-ended'
/** News from just before the stop can still say "playing" */
const ENDED_GRACE_MS = 1500
let endedAt = 0
/** when this page last started to play; a claim of another page from before does not count */
let startedAt = 0

/** Media of another page: what the mini player is for. The page that plays has controls of its own. */
export const elsewhere = computed(() => {
	const c = media.current
	return c && c.host !== hostId && c.host !== media.ended && media.now - media.seen < ALIVE_MS ? c : null
})

let channel: BroadcastChannel | null = null
let appId: string | null = null
let owner: string | null = null

/**
 *
 * @param m
 */
function post(m: Message) {
	try {
		channel?.postMessage(m)
	} catch {
		// channel closed
	}
}

/**
 * Notes the news of a page and decides anew what is shown.
 *
 * @param host page
 * @param state its playback, or null when it has none any more
 */
function note(host: string, state: MediaState | null) {
	const now = Date.now()
	if (state) {
		peers.set(host, { state, seen: now, played: state.playing || !!peers.get(host)?.played })
		if (state.playing && media.ended === host && now - endedAt > ENDED_GRACE_MS) {
			setEnded(null)
		}
	} else {
		peers.delete(host)
	}
	for (const [id, p] of peers) {
		if (now - p.seen > ALIVE_MS) {
			peers.delete(id)
		}
	}
	const best = pick([...peers.values()], hostId, owner)
	media.now = now
	media.current = best?.state ?? null
	media.seen = best?.seen ?? 0
}

/**
 * Remembers across pages of this tab that a playback was ended.
 *
 * @param host page that played, or null
 */
function setEnded(host: string | null) {
	media.ended = host
	endedAt = Date.now()
	try {
		if (host) {
			sessionStorage.setItem(ENDED_KEY, host)
		} else {
			sessionStorage.removeItem(ENDED_KEY)
		}
	} catch {
		// no session storage: shown again as paused on the next page
	}
}

/**
 *
 */
function publish() {
	const l = readLocal()
	media.localLoaded = l.loaded
	if (l.playing && !media.localPlaying && !localIsLive()) {
		// started (or resumed) here: the others pause
		startedAt = Date.now()
		post({ t: 'claim', host: hostId, at: startedAt })
	}
	media.localPlaying = l.playing
	if (!l.loaded) {
		if (peers.has(hostId)) {
			note(hostId, null)
			post({ t: 'gone', host: hostId })
		}
		return
	}
	// lets other tabs bring this one to the front ("Go to player")
	if (window.top === window && !window.name.startsWith('nxe-media-')) {
		window.name = 'nxe-media-' + hostId
	}
	const state: MediaState = { host: hostId, app: appId, title: l.title, artist: l.artist, album: l.album, art: l.art, playing: l.playing, canPrev: l.canPrev, canNext: l.canNext, pos: l.pos, dur: l.dur }
	note(hostId, state)
	post({ t: 'state', state })
}

/**
 *
 * @param activeApp
 * @param stageOwner host id of the page under the stage, if this page is on one
 */
export function initMedia(activeApp: string | null, stageOwner: string | null): void {
	if (!('BroadcastChannel' in window)) {
		return
	}
	appId = activeApp
	owner = stageOwner
	try {
		media.ended = sessionStorage.getItem(ENDED_KEY)
	} catch {
		// no session storage
	}
	installMediaHooks()
	channel = new BroadcastChannel(CHANNEL)
	channel.onmessage = (e) => {
		const m = parse(e.data)
		if (!m) {
			return
		}
		if (m.t === 'ping' && media.localLoaded) {
			publish()
		} else if (m.t === 'cmd' && m.host === hostId) {
			runCommand(m.c)
		} else if (m.t === 'state' && m.state.host !== hostId) {
			note(m.state.host, m.state)
		} else if (m.t === 'gone' && m.host !== hostId) {
			note(m.host, null)
		} else if (m.t === 'claim' && m.host !== hostId && media.localPlaying && startedAt <= m.at) {
			pauseLocal()
		} else if (m.t === 'logout' && media.localLoaded) {
			runCommand('stop')
		}
	}
	onMediaChange(publish)
	// Background tabs throttle timers, messages still arrive at once: a slow heartbeat is enough
	setInterval(() => {
		media.now = Date.now()
		if (media.localLoaded) {
			publish()
		}
	}, 5000)
	window.addEventListener('pagehide', () => {
		if (media.localLoaded) {
			post({ t: 'gone', host: hostId })
		}
	})
	post({ t: 'ping' })
	publish()
}

/**
 *
 * @param c
 */
export function command(c: Command): void {
	if (!media.current) {
		return
	}
	if (media.current.host === hostId) {
		runCommand(c)
	} else {
		post({ t: 'cmd', host: media.current.host, c })
	}
}

/** Ends the playback: stops it and puts the mini player away. */
export function endPlayback(): void {
	if (media.current) {
		command('stop')
		setEnded(media.current.host)
	}
}

/** The person logs out: stop here and in every other page of this cloud. */
export function stopAllMedia(): void {
	post({ t: 'logout' })
	if (media.localLoaded) {
		runCommand('stop')
	}
}

export const MEDIA_HOST_ID = hostId
