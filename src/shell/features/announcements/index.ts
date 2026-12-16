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
	// The content frame moves down by the banner's height instead of being covered
	const root = document.documentElement
	const update = () => {
		const hgt = host.firstElementChild ? Math.ceil(host.getBoundingClientRect().height) : 0
		root.style.setProperty('--nxe-ann-h', hgt ? hgt + 8 + 'px' : '0px')
	}
	new ResizeObserver(update).observe(host)
	new MutationObserver(update).observe(host, { childList: true, subtree: true })
	update()
}
