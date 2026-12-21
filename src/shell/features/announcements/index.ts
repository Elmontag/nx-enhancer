/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { Announcement } from '@/shared/types'

import { createApp, h } from 'vue'
import Banner from './Banner.vue'

/**
 *
 * @param items
 * @param dismissed
 */
export function mountAnnouncements(items: Announcement[], dismissed: string[]): void {
	if (!items.length) {
		return
	}
	const host = document.createElement('div')
	host.id = 'nxe-announcements'
	document.body.appendChild(host)
	createApp({ render: () => h(Banner, { items, dismissed }) }).mount(host)
	// The page moves down by the banner instead of being covered by it. --nxe-ann-h is the
	// banner's height plus a gap, --nxe-ann-top the whole band from the top of the window to
	// below the banner (styles/_announcements.scss). Dismissed: both 0, the page moves back.
	const root = document.documentElement
	const update = () => {
		const box = host.firstElementChild ? host.getBoundingClientRect() : null
		const hgt = box ? Math.ceil(box.height) : 0
		root.style.setProperty('--nxe-ann-h', hgt ? hgt + 8 + 'px' : '0px')
		root.style.setProperty('--nxe-ann-top', hgt ? Math.ceil(box!.bottom) + 8 + 'px' : '0px')
	}
	new ResizeObserver(update).observe(host)
	new MutationObserver(update).observe(host, { childList: true, subtree: true })
	update()
}
