/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { generateUrl } from '@nextcloud/router'

/** What Nextcloud's theming puts into the page; the rest of the address stays, also with /index.php */
const THEMING = /\/apps\/theming\/manifest\/[^/]*$/

/**
 * As early as possible: until then the page offers its app alone, and whoever installs in
 * that moment gets "Dashboard" instead of the cloud. Nextcloud's web root is not known yet,
 * so the address comes from the link that is already there; without one it is left to
 * `useOwnManifest()`.
 */
export function useOwnManifestEarly() {
	const href = document.querySelector('link[rel="manifest"]')?.getAttribute('href')
	if (href && THEMING.test(href)) {
		useOwnManifest(href.replace(THEMING, '/apps/nxenhancer/manifest.webmanifest'))
	}
}

/**
 * Points the page at the manifest of the whole cloud (lib/Service/ManifestService.php)
 * instead of the one of the open app, so installing from any page installs the same app.
 * No service worker of our own: the files app registers one for the whole cloud, a second
 * one would replace it.
 *
 * @param href the address of the manifest
 */
export function useOwnManifest(href = generateUrl('/apps/nxenhancer/manifest.webmanifest')) {
	let link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')
	if (!link) {
		link = document.createElement('link')
		link.rel = 'manifest'
		document.head.append(link)
	}
	// the shortcuts are personal: the browser sends the session along
	link.crossOrigin = 'use-credentials'
	link.href = href
}
