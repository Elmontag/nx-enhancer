/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { reactive } from 'vue'
import { ocs } from '@/shared/api'

/**
 * Unread notifications, for the badge on "More" and on the icon of the installed app. Asked
 * from the notifications API: the bell of the notifications app tells it only by its look.
 * Without that app (or when the request fails) there is no number.
 */
export const notifications = reactive({ count: 0 })

/**
 * Shows the number on the icon of the installed app; in a browser tab this does nothing.
 *
 * @param count unread notifications
 */
export function setBadge(count: number) {
	const nav = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>, clearAppBadge?: () => Promise<void> }
	const done = count > 0 ? nav.setAppBadge?.(count) : nav.clearAppBadge?.()
	done?.catch(() => { /* not allowed here: no badge */ })
}

/**
 * Asks for the number again.
 */
export async function refreshNotifications(): Promise<void> {
	try {
		const list = await ocs<unknown[]>('GET', 'apps/notifications/api/v2/notifications')
		notifications.count = Array.isArray(list) ? list.length : 0
	} catch {
		notifications.count = 0
	}
	setBadge(notifications.count)
}
