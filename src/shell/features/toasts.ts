/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { NC } from '@/shared/compat'
import { onDomChange } from '@/shared/dom'

/**
 * Gathers Nextcloud's toasts in one stack next to the rail instead of the top right
 * corner. The toast elements themselves are only moved, never changed; closing and
 * timeouts keep working as Nextcloud implemented them.
 */
export function mountToasts(): void {
	let box: HTMLElement | null = null
	const collect = () => {
		// @nc-compat 34+: @nextcloud/dialogs renders toasts with Toastify as direct children of body
		const list = document.querySelectorAll<HTMLElement>(NC.toast)
		if (!list.length) {
			return
		}
		if (!box?.isConnected) {
			box = document.createElement('div')
			box.id = 'nxe-toasts'
			document.body.appendChild(box)
		}
		list.forEach((el) => box!.appendChild(el))
	}
	collect()
	onDomChange(collect)
}
