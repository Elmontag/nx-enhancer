/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * On the login page nobody is signed in: whatever this app kept in the tab goes, above all the
 * last content of the start page (src/shared/remember.ts). Logging out clears it as well; this is
 * for a session that ended by itself, where Nextcloud leaves the storage as it is.
 *
 * No imports, so the login page loads nothing else.
 */
try {
	Object.keys(sessionStorage).filter((k) => k.startsWith('nxe')).forEach((k) => sessionStorage.removeItem(k))
} catch {
	// no storage: nothing was kept
}

export {}
