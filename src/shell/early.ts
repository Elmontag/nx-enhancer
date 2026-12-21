/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { installMediaHooks } from './features/media/session'

/**
 * Loaded before the scripts of all apps: a player announces its media keys (previous, next …)
 * once while it starts. Whoever listens later never learns about them.
 */
const features = document.querySelector('meta[name="nxenhancer-shell"]')?.getAttribute('content')?.split(' ') ?? []
let off = new URLSearchParams(window.location.search).get('nxe') === 'off'
try {
	// a stored switch the administration does not allow is removed by the shell
	// (features/emergency.ts) on the first page after; only that page misses the hooks
	off ||= localStorage.getItem('nxenhancer.off') === '1'
} catch {
	// no storage: not switched off
}
if (features.includes('media') && !off) {
	installMediaHooks()
}
