/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { forgetDevice } from '../logout'
import { adoptLook } from './look'
import { MEDIA_HOST_ID, stopAllMedia } from './store'
import { safeUrl } from '@/shared/url'

/**
 * The stage keeps media playing while the user works in other apps in the same tab:
 * the page that plays stays loaded, and the next page opens in a full-size frame of
 * the same origin on top of it. Leaving the stage (back to the playing app) just
 * removes the frame. The frame has exactly the user's rights – it is the same cloud.
 *
 * Media can also start on the stage (it then pauses the page below). Leaving that app keeps its
 * frame loaded and hidden ("kept"), the next app opens in a new frame on top; going back to
 * the app that plays shows the kept frame again.
 */
const STAGE_NAME = 'nxe-stage:'
let frame: HTMLIFrameElement | null = null
let kept: HTMLIFrameElement | null = null
/** host id (store.ts) of the media in the kept frame */
let keptHost: string | null = null
let titleWatch: MutationObserver | null = null
let hostUrl = ''
let keepsAddress = false
let hostTitle = ''
/** The address of the stage page could not be shown: kept here, so that a reload finds it again. */
const RETURN_KEY = 'nxe-stage-return'

/**
 * AngularJS (the Music app) compares the address with its own on every digest and loads the
 * page anew when it left the app's path – that would end the playback. Such a page keeps its
 * address while other apps are on the stage.
 */
function watchesAddress(): boolean {
	return 'angular' in window || !!document.querySelector('[ng-app], [data-ng-app], .ng-scope')
}

/**
 * After a reload of a page that kept its own address: on to the page that was on the stage.
 * Returns true if the browser leaves this page.
 *
 * @param isPage which addresses are regular pages
 */
export function resumeStage(isPage: (href: string) => boolean): boolean {
	try {
		const url = safeUrl(sessionStorage.getItem(RETURN_KEY), true)
		sessionStorage.removeItem(RETURN_KEY)
		const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
		if (!url || isStaged() || nav?.type !== 'reload' || !isPage(url)) {
			return false
		}
		window.location.replace(url)
		return true
	} catch {
		return false // no session storage
	}
}

/**
 *
 */
export function isStaged(): boolean {
	try {
		return window.parent !== window && window.name.startsWith(STAGE_NAME) && window.parent.location.origin === window.location.origin
	} catch {
		return false
	}
}

/** Host id of the page that owns the stage this page runs in. */
export function stageOwner(): string | null {
	return isStaged() ? window.name.slice(STAGE_NAME.length) : null
}

/** Host id of the media kept playing in a hidden frame of the same stage, if any. */
export function keptOnStage(): string | null {
	try {
		return isStaged() ? (window.frameElement as HTMLElement | null)?.dataset.nxeKept ?? null : null
	} catch {
		return null
	}
}

/**
 *
 */
export function stageOpen(): boolean {
	return !!frame
}

/**
 *
 * @param href
 */
export function openStage(href: string): boolean {
	const url = safeUrl(href, true)
	if (!url || isStaged()) {
		return false
	}
	if (!frame) {
		if (!kept) {
			hostUrl = window.location.href
			hostTitle = document.title
			keepsAddress = watchesAddress()
		}
		frame = document.createElement('iframe')
		frame.id = 'nxe-stage'
		frame.name = STAGE_NAME + MEDIA_HOST_ID
		frame.title = document.title
		if (keptHost) {
			frame.dataset.nxeKept = keptHost
		}
		frame.addEventListener('load', sync)
		document.body.appendChild(frame)
		document.documentElement.classList.add('nxe-staged')
	}
	frame.src = url
	frame.focus()
	return true
}

/**
 * The stage page plays and the person moves on: it stays loaded behind the next one.
 *
 * @param href the next page
 * @param host host id of the media in the frame that asks
 */
function keepStage(href: string, host: string) {
	const url = safeUrl(href, true)
	if (!frame || !url) {
		return
	}
	kept?.remove()
	kept = frame
	keptHost = host
	frame = null
	titleWatch?.disconnect()
	kept.removeEventListener('load', sync)
	kept.id = 'nxe-stage-kept'
	kept.setAttribute('aria-hidden', 'true')
	kept.tabIndex = -1
	openStage(url)
}

/**
 * Back to the app that plays in the kept frame: it is the stage page again.
 *
 * @param host host id the frame that asks wants to see
 */
function revealKept(host: string) {
	if (!frame || !kept || keptHost !== host) {
		return
	}
	titleWatch?.disconnect()
	frame.remove()
	frame = kept
	kept = null
	keptHost = null
	frame.id = 'nxe-stage'
	frame.removeAttribute('aria-hidden')
	frame.removeAttribute('tabindex')
	delete frame.dataset.nxeKept
	frame.addEventListener('load', sync)
	sync()
	frame.focus()
}

/**
 *
 */
export function closeStage(): void {
	if (!frame) {
		return
	}
	// the design may have changed on the stage page without loading it anew (settings pages)
	try {
		adoptLook(frame.contentDocument)
	} catch {
		// the frame shows something we cannot read: keep the look
	}
	titleWatch?.disconnect()
	frame.remove()
	frame = null
	// back to the page below: what was kept behind the stage goes with it
	kept?.remove()
	kept = null
	keptHost = null
	document.documentElement.classList.remove('nxe-staged')
	if (keepsAddress) {
		// the app went on with its own address and title, e.g. to the next track
		remember(null)
	} else {
		history.replaceState(history.state, '', hostUrl)
		document.title = hostTitle
	}
	(document.querySelector('#nxe-rail [aria-current="page"]') as HTMLElement | null)?.focus()
}

/** The playing page is no longer needed: continue with the stage page as the real page. */
export function promoteStage(): void {
	const href = currentStageUrl()
	if (href) {
		window.location.replace(href)
	}
}

/**
 *
 */
function currentStageUrl(): string | null {
	try {
		return frame?.contentWindow?.location.href ?? null
	} catch {
		return null
	}
}

/**
 * Keeps the address of the stage page for a reload.
 *
 * @param href address, or null to forget it
 */
function remember(href: string | null) {
	try {
		if (href) {
			sessionStorage.setItem(RETURN_KEY, href)
		} else {
			sessionStorage.removeItem(RETURN_KEY)
		}
	} catch {
		// no session storage: a reload shows the playing app
	}
}

/**
 * Shows address and title of the stage page in the browser.
 */
function sync() {
	try {
		const doc = frame?.contentDocument
		const href = currentStageUrl()
		if (!doc || !href || new URL(href).origin !== window.location.origin) {
			return
		}
		// logged out on the stage (or the session ended): the whole tab goes to the login
		if (doc.body?.id === 'body-login' || /\/(index\.php\/)?login(\/|$)/.test(new URL(href).pathname)) {
			stopAllMedia()
			forgetDevice()
			window.location.replace(href)
			return
		}
		// prepared while hidden, so the playing page looks right when the stage closes
		adoptLook(doc)
		if (keepsAddress) {
			remember(href)
			return
		}
		history.replaceState(history.state, '', href)
		document.title = doc.title
		titleWatch?.disconnect()
		titleWatch = new MutationObserver(() => { document.title = doc.title })
		titleWatch.observe(doc.querySelector('title') ?? doc.head, { childList: true, characterData: true, subtree: true })
	} catch {
		// the frame navigated somewhere we cannot read: leave address and title as they are
	}
}

/** Messages from the stage frame to its host page. */
export function listenToStage(): void {
	window.addEventListener('message', (e) => {
		if (e.origin !== window.location.origin || !frame || e.source !== frame.contentWindow) {
			return
		}
		const { t, href, host } = (e.data ?? {}) as { t?: unknown, href?: unknown, host?: unknown }
		if (t === 'nxe:stage:close') {
			closeStage()
		} else if (t === 'nxe:stage:promote') {
			promoteStage()
		} else if (t === 'nxe:stage:keep' && typeof href === 'string' && typeof host === 'string') {
			keepStage(href, host)
		} else if (t === 'nxe:stage:reveal' && typeof host === 'string') {
			revealKept(host)
		}
	})
}

/**
 * Called inside the stage frame.
 *
 * @param t what the host page should do
 * @param data what goes with it
 * @param data.href the next page (keep)
 * @param data.host host id of the media: of the frame that asks (keep), to show (reveal)
 */
export function askHost(t: 'nxe:stage:close' | 'nxe:stage:promote' | 'nxe:stage:keep' | 'nxe:stage:reveal', data: { href?: string, host?: string } = {}): void {
	window.parent.postMessage({ t, ...data }, window.location.origin)
}
