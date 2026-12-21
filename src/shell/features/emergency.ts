/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

export const OFF_KEY = 'nxenhancer.off'

/**
 * The emergency switch: ?nxe=off shows the plain Nextcloud interface, ?nxe=on brings the
 * enhanced one back.
 *
 * It is a way out when something looks broken, not a way around the administration: only
 * where people may switch the interface off for themselves (and for administrators) does
 * it last in this browser. Everyone else gets the plain interface for this one page view,
 * and a switch stored earlier no longer counts.
 *
 * @param search the address's query string
 * @param storage where a lasting switch is kept
 * @param mayStayOff whether the switch may outlast this page view
 * @return whether the interface stays off on this page
 */
export function emergencySwitch(search: string, storage: Storage | null, mayStayOff: boolean): boolean {
	const p = new URLSearchParams(search).get('nxe')
	try {
		if (p === 'on' || (storage && !mayStayOff)) {
			storage?.removeItem(OFF_KEY)
		} else if (p === 'off') {
			storage?.setItem(OFF_KEY, '1')
		}
		return p === 'off' || (mayStayOff && storage?.getItem(OFF_KEY) === '1')
	} catch {
		// no storage: only the address decides
		return p === 'off'
	}
}

/**
 * The browser's local storage, or null where it is blocked.
 */
export function localStore(): Storage | null {
	try {
		return window.localStorage
	} catch {
		return null
	}
}
