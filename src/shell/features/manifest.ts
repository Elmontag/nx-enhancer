/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { generateUrl } from '@nextcloud/router'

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
