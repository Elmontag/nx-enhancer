/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Resolves with the first element matching the selector, or null after the timeout.
 *
 * @param selector
 * @param timeout
 * @param root
 */
export function waitFor<T extends Element = Element>(selector: string, timeout = 8000, root: ParentNode = document): Promise<T | null> {
	const found = root.querySelector<T>(selector)
	if (found) {
		return Promise.resolve(found)
	}
	return new Promise((resolve) => {
		let t: ReturnType<typeof setTimeout> | undefined = undefined
		const obs = new MutationObserver(() => {
			const el = root.querySelector<T>(selector)
			if (el) {
				obs.disconnect()
				clearTimeout(t)
				resolve(el)
			}
		})
		obs.observe(document.documentElement, { childList: true, subtree: true })
		t = setTimeout(() => { obs.disconnect(); resolve(null) }, timeout)
	})
}

/**
 * One shared, frame-throttled observer for all features that need to react to
 * DOM changes of other apps (never more than one callback run per frame).
 */
const watchers = new Set<() => void>()
let observer: MutationObserver | null = null
let queued = false

/**
 *
 * @param fn
 */
export function onDomChange(fn: () => void): () => void {
	watchers.add(fn)
	if (!observer) {
		observer = new MutationObserver(() => {
			if (queued) {
				return
			}
			queued = true
			requestAnimationFrame(() => {
				queued = false
				watchers.forEach((w) => {
					try {
						w()
					} catch (e) {
						// eslint-disable-next-line no-console -- diagnostics for administrators, never user data
						console.warn('[NX Enhancer]', e)
					}
				})
			})
		})
		observer.observe(document.body, { childList: true, subtree: true })
	}
	return () => watchers.delete(fn)
}

/**
 *
 * @param el
 */
export function isEditable(el: EventTarget | null): boolean {
	return el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))
}
