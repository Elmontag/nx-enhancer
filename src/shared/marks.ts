/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/** Sent to the window when another design is in place (liveTheme.ts → shell/features/rail/lens.ts). */
export const THEME_EVENT = 'nxe:theme'

/** Marks the styles read from the page, by the meta element they come from (lib/Service/PageMarks.php). */
const MARKS = { 'nxenhancer-shell': 'data-nxe', 'theme-bg': 'data-nxe-bg', 'theme-edge': 'data-nxe-edge' } as const

/**
 * Brings the attributes of the page in line with its meta elements. The server writes both; this
 * follows every change made here, and steps in should a page come without the attributes.
 */
export function syncMarks(): void {
	const page = document.documentElement
	for (const [name, attribute] of Object.entries(MARKS)) {
		const content = document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)?.content ?? null
		if (page.getAttribute(attribute) === content) {
			continue
		}
		if (content === null) {
			page.removeAttribute(attribute)
		} else {
			page.setAttribute(attribute, content)
		}
	}
}
