/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Short number for a text, so that the browser's storage does not tell what it stands for.
 *
 * @param text what to shorten
 */
export function shorten(text: string): string {
	let h = 5381
	for (let i = 0; i < text.length; i++) {
		h = (Math.imul(h, 33) ^ text.charCodeAt(i)) >>> 0
	}
	return h.toString(36)
}
