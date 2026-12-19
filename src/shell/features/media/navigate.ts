/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { askHost, isStaged, keptOnStage, openStage, stageOwner } from './stage'
import { media, MEDIA_HOST_ID } from './store'
import { appOf, safeUrl } from '@/shared/url'

let enabled = false
let ownApp: string | null = null

/**
 *
 * @param activeApp
 */
export function enableContinuity(activeApp: string | null): void {
	enabled = true
	ownApp = activeApp
	// Links of any app on the playing page: leave the app → open on the stage instead
	window.addEventListener('click', onAnyClick)
}

/**
 * The stage page itself plays (it took over from the page below): the next page opens on a
 * new stage and this one stays loaded behind it.
 *
 * @param href the next page
 */
function keepPlaying(href: string): boolean {
	askHost('nxe:stage:keep', { href, host: MEDIA_HOST_ID })
	return true
}

/**
 *
 * @param e
 */
function plain(e: MouseEvent): boolean {
	return e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey
}

/**
 * Decides what a click on an app link should do. Returns true if it was handled
 * (the default navigation must then be prevented by the caller).
 *
 * @param href
 * @param targetApp
 * @param e
 */
export function routeTo(href: string, targetApp: string | null, e: MouseEvent): boolean {
	if (!enabled || !plain(e)) {
		return false
	}
	// In the stage: going to the app that plays just reveals the page underneath
	const owner = stageOwner()
	if (owner && media.current?.host === owner && targetApp && targetApp === media.current.app) {
		askHost('nxe:stage:close')
		return true
	}
	// ... or the frame kept behind this one
	const keptHost = keptOnStage()
	if (keptHost && media.current?.host === keptHost && targetApp && targetApp === media.current.app) {
		askHost('nxe:stage:reveal', { host: keptHost })
		return true
	}
	if (isStaged()) {
		if (media.localPlaying && targetApp !== ownApp && isPage(href)) {
			return keepPlaying(href)
		}
		// nothing plays any more below (nor behind): the next page is a normal one again
		if (media.ended === owner && !keptHost && isPage(href)) {
			window.parent.location.href = href
			return true
		}
		return false
	}
	// On the playing page: other apps open on the stage, playback continues. Only what plays here
	// counts – another tab may report media of its own at the same time
	if (media.localPlaying && targetApp !== ownApp && isPage(href)) {
		return openStage(href)
	}
	return false
}

/**
 * Only regular pages go on the stage – never downloads, APIs, WebDAV or logout.
 *
 * @param href
 */
export function isPage(href: string): boolean {
	let url: URL
	try {
		url = new URL(href, window.location.href)
	} catch {
		return false
	}
	const path = url.pathname
	return url.origin === window.location.origin
		&& /\/(index\.php\/)?(apps|settings|f)\//.test(path)
		&& !/\/(ajax|api|ocs|download|logout|preview|thumbnail|avatar)(\/|$)/i.test(path)
		&& !/\.(php|js|mjs|css|svg|png|jpe?g|gif|webp|ico|pdf|zip|json|xml|ics|vcf)$/i.test(path)
		&& !url.searchParams.has('download')
}

/**
 *
 * @param e
 */
function onAnyClick(e: MouseEvent) {
	if (e.defaultPrevented || !plain(e) || !media.localPlaying) {
		return
	}
	const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
	if (!a || a.closest('#nxe-rail, #nxe-palette') || (a.target && a.target !== '_self') || a.hasAttribute('download')) {
		return
	}
	const href = safeUrl(a.getAttribute('href'), true)
	if (!href || !isPage(href)) {
		return
	}
	if (appOf(href) === ownApp) {
		return
	}
	if (isStaged() ? keepPlaying(href) : openStage(href)) {
		e.preventDefault()
	}
}
