/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { NC } from '@/shared/compat'

/**
 * Some apps compute "visible from the bottom of the header" from #header.offsetHeight.
 * With the rail the header no longer takes space at the top, so it reports 0 there.
 * Only this one element instance is affected, and only while the shell is active.
 */
export function patchHeaderHeight(): void {
	const header = document.querySelector<HTMLElement>(NC.header)
	if (!header || Object.hasOwn(header, 'offsetHeight')) {
		return
	}
	const native = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight')?.get
	if (!native) {
		return
	}
	try {
		// @nc-compat 34-35: e.g. the Music app measures the header to place its sticky toolbar
		Object.defineProperty(header, 'offsetHeight', {
			configurable: true,
			get() {
				return document.querySelector('meta[name="nxenhancer-shell"]') ? 0 : native.call(header)
			},
		})
		setTimeout(() => window.dispatchEvent(new Event('resize')), 300)
	} catch {
		// non-configurable in some engine: apps keep the real value
	}
}
