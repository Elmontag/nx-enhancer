/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * What was typed on the design page and is not saved yet, by the field it belongs to. It outlasts
 * a look at another module; before the page itself is left, the browser asks.
 */
const drafts = new Map<string, unknown>()

const ask = (e: BeforeUnloadEvent) => e.preventDefault()

/**
 * Remembers a draft, or forgets it.
 *
 * @param key field
 * @param value what was typed; undefined when nothing is unsaved
 */
export function keepDraft(key: string, value: unknown) {
	if (value === undefined) {
		drafts.delete(key)
	} else {
		drafts.set(key, value)
	}
	if (drafts.size) {
		addEventListener('beforeunload', ask)
	} else {
		removeEventListener('beforeunload', ask)
	}
}

/**
 * @param key field
 * @return what was typed, undefined when nothing is unsaved
 */
export const draftOf = <T>(key: string) => drafts.get(key) as T | undefined
