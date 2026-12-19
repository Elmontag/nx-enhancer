/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { Command } from './protocol'

import { safeUrl } from '@/shared/url'

/**
 * Observes media playback of whatever app runs in this page – without knowing the app.
 *
 * - Media elements are noticed through their play/pause events and through a thin wrapper
 *   around HTMLMediaElement.play (detached `new Audio()` elements fire no DOM events).
 * - Track controls come from the handlers the app itself registers for the media keys
 *   (navigator.mediaSession.setActionHandler); we remember them and call them on request.
 *
 * Both wrappers call the original and return its result unchanged.
 */
const elements = new Set<HTMLMediaElement>()
const handlers = new Map<string, MediaSessionActionHandler>()
const listeners = new Set<() => void>()
let installed = false

/**
 *
 */
function changed() {
	listeners.forEach((fn) => fn())
}

/**
 *
 * @param el
 */
function track(el: unknown) {
	if (el instanceof HTMLMediaElement && !elements.has(el)) {
		elements.add(el)
		for (const ev of ['play', 'playing', 'pause', 'ended', 'emptied', 'seeked', 'durationchange']) {
			el.addEventListener(ev, changed)
		}
	}
}

/**
 *
 */
export function installMediaHooks(): void {
	if (installed) {
		return
	}
	installed = true
	document.addEventListener('play', (e) => { track(e.target); changed() }, true)
	document.addEventListener('pause', changed, true)
	try {
		const proto = HTMLMediaElement.prototype
		const play = proto.play
		proto.play = function(this: HTMLMediaElement, ...args: []) {
			track(this)
			const result = play.apply(this, args)
			queueMicrotask(changed)
			return result
		}
	} catch {
		// read-only in some environments: DOM events still work
	}
	try {
		const ms = navigator.mediaSession
		if (ms && typeof ms.setActionHandler === 'function') {
			const set = ms.setActionHandler.bind(ms)
			ms.setActionHandler = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
				if (handler) {
					handlers.set(action, handler)
				} else {
					handlers.delete(action)
				}
				set(action, handler)
				changed()
			}
		}
	} catch {
		// no media session support
	}
}

/**
 *
 * @param fn
 */
export function onMediaChange(fn: () => void): () => void {
	listeners.add(fn)
	return () => listeners.delete(fn)
}

/**
 *
 */
function audible(): HTMLMediaElement | null {
	let best: HTMLMediaElement | null = null
	for (const el of elements) {
		if (!el.isConnected && el.paused && el.ended) {
			elements.delete(el)
			continue
		}
		if (!el.paused && !el.ended) {
			return el
		}
		if (el.currentSrc && !el.ended) {
			best = best ?? el
		}
	}
	return best
}

export interface LocalMedia {
	title: string
	artist: string
	album: string
	art: string
	playing: boolean
	loaded: boolean
	canPrev: boolean
	canNext: boolean
	pos: number
	dur: number
}

/**
 *
 */
export function readLocal(): LocalMedia {
	const ms = navigator.mediaSession
	const md = ms?.metadata
	const el = audible()
	const playing = (el ? !el.paused : false) || ms?.playbackState === 'playing'
	const loaded = !!el || !!md?.title
	return {
		title: md?.title ?? '',
		artist: md?.artist ?? '',
		album: md?.album ?? '',
		art: safeUrl(md?.artwork?.[0]?.src, true) ?? '',
		playing,
		loaded,
		// A player registers its keys when it loads, but describes a track only once it plays:
		// without that, something else is playing (e.g. a video in Files)
		canPrev: !!md?.title && handlers.has('previoustrack'),
		canNext: !!md?.title && handlers.has('nexttrack'),
		pos: el?.currentTime ?? 0,
		dur: el && Number.isFinite(el.duration) ? el.duration : 0,
	}
}

/**
 * A live stream (a call in Talk) plays: it neither pauses others nor gets paused – music must
 * never mute a call.
 */
export function localIsLive(): boolean {
	const el = audible()
	return !!el && !el.paused && !!el.srcObject
}

/** Pauses what plays here, through the app's own controls where it has them. */
export function pauseLocal(): void {
	if (readLocal().playing && !localIsLive()) {
		runCommand('toggle')
	}
}

/**
 *
 * @param c
 */
export function runCommand(c: Command): void {
	const el = audible()
	const playing = readLocal().playing
	const call = (action: MediaSessionAction) => {
		const h = handlers.get(action)
		if (!h) {
			return false
		}
		h({ action })
		return true
	}
	if (c === 'toggle' || c === 'stop') {
		const pause = c === 'stop' || playing
		if (c !== 'stop' || !call('stop')) {
			call(pause ? 'pause' : 'play')
		}
		// No handler, or one that belongs to another player of this page: use the element itself
		setTimeout(() => {
			if (el && el.paused !== pause) {
				if (pause) {
					el.pause()
				} else {
					el.play().catch(() => undefined)
				}
			}
		}, 150)
	} else {
		call(c)
	}
	setTimeout(changed, 250)
}
