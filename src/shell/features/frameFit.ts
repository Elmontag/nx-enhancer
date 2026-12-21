/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Fits an app's pinned main area to the content frame.
 *
 * The frame is the containing block of fixed elements (contain: layout, issue #5), so an
 * app that pins its area with inset: 0 fills it already. Apps that size the area from the
 * window instead (ONLYOFFICE: 100dvh minus their own header height) end up too short, with
 * an empty band below, or too tall, running under the phone's bar. One geometric rule
 * decides, the same for every app and without app names:
 *
 * the element is pinned (fixed, or absolute in a box covering the frame), spans the frame's
 * full width, covers its top edge, is at least half as tall as the frame, and its bottom
 * edge misses the frame's bottom edge.
 *
 * Such an element is marked with data-nxe-fit; the shell styles then pin it to the frame
 * (inset: 0, 100 %). Everything else stays untouched: toolbars and headers are less than
 * half the frame, sidebars and drawers less than its width, dialogs hang on body.
 *
 * "Fixed" also covers absolute elements whose positioned ancestor covers the frame exactly,
 * and a Nextcloud page of the same origin embedded large into the frame gets the same rule
 * with its own window as the frame.
 */

export const FIT_ATTR = 'data-nxe-fit'

/** pixels of rounding that still count as the same edge */
export const EDGE = 1

export interface Box { left: number, top: number, width: number, height: number }

/**
 * The rule. Pure, so the unit tests decide it without a browser.
 *
 * @param el the element's border box
 * @param frame the frame's padding box (the containing block)
 */
export function needsFit(el: Box, frame: Box): boolean {
	if (el.width <= 0 || el.height <= 0 || frame.width <= 0 || frame.height <= 0) {
		return false
	}
	const spans = Math.abs(el.left - frame.left) <= EDGE && Math.abs(el.width - frame.width) <= EDGE
	const coversTop = el.top <= frame.top + EDGE
	const large = el.height >= frame.height / 2
	const bottomOff = Math.abs(el.top + el.height - (frame.top + frame.height)) > EDGE
	const topOff = Math.abs(el.top - frame.top) > EDGE
	return spans && coversTop && large && (bottomOff || topOff)
}

/**
 * The frame: Nextcloud's content element directly under body.
 */
export function frameElement(): HTMLElement | null {
	return document.querySelector<HTMLElement>('body > #content, body > #content-vue')
}

/**
 * The frame's padding box, the containing block of its pinned descendants.
 *
 * @param frame the content frame
 */
function paddingBox(frame: HTMLElement): Box {
	const r = frame.getBoundingClientRect()
	return { left: r.left + frame.clientLeft, top: r.top + frame.clientTop, width: frame.clientWidth, height: frame.clientHeight }
}

/**
 * Where the rule applies: the frame on our page, or the window of a Nextcloud page an app
 * embeds into the frame (ONLYOFFICE opened from Files loads its editor page in an iframe;
 * that page has no header and no shell, yet subtracts a header height of 50 px).
 */
interface Scope {
	root: HTMLElement
	box: () => Box
}

/**
 *
 * @param a first box
 * @param b second box
 */
function same(a: Box, b: Box): boolean {
	return Math.abs(a.left - b.left) <= EDGE && Math.abs(a.top - b.top) <= EDGE
		&& Math.abs(a.width - b.width) <= EDGE && Math.abs(a.height - b.height) <= EDGE
}

/**
 * Whether the element is pinned and inset: 0 would lay it exactly over the scope: fixed
 * (the scope is its containing block), or absolute in a box that covers the scope exactly.
 *
 * @param el the element to check
 * @param box the scope's box
 */
function pinned(el: HTMLElement, box: Box): boolean {
	const pos = el.ownerDocument.defaultView?.getComputedStyle(el).position
	if (pos === 'fixed') {
		return true
	}
	if (pos !== 'absolute') {
		return false
	}
	const parent = el.offsetParent
	if (!(parent instanceof HTMLElement) || parent === el.ownerDocument.body) {
		// the initial containing block: the window of the page
		const html = el.ownerDocument.documentElement
		return same({ left: 0, top: 0, width: html.clientWidth, height: html.clientHeight }, box)
	}
	return same(paddingBox(parent), box)
}

const STYLE = '[data-nxe-fit]{inset:0!important;width:100%!important;height:100%!important;min-height:0!important;max-height:none!important;margin:0!important}'
const embedded = new WeakSet<Document>()

/**
 * Applies the rule inside a same-origin page embedded into the scope, once it has loaded.
 * Small iframes (previews, widgets) and other origins are left alone.
 *
 * @param frame the iframe
 * @param outer the box of the scope it lies in
 */
function embed(frame: HTMLIFrameElement, outer: Box): void {
	const r = frame.getBoundingClientRect()
	if (r.width < outer.width / 2 || r.height < outer.height / 2) {
		return
	}
	const attach = () => {
		let doc: Document | null = null
		try {
			doc = frame.contentDocument
		} catch {
			// another origin
		}
		if (!doc?.body || !doc.defaultView || embedded.has(doc)) {
			return
		}
		embedded.add(doc)
		const style = doc.createElement('style')
		style.textContent = STYLE
		doc.head.appendChild(style)
		const html = doc.documentElement
		watch({ root: doc.body, box: () => ({ left: 0, top: 0, width: html.clientWidth, height: html.clientHeight }) }, doc.defaultView)
	}
	frame.addEventListener('load', attach)
	if (frame.contentDocument?.readyState === 'complete') {
		attach()
	}
}

/**
 * Checks the given elements (and, if asked, their descendants) and marks the ones the
 * rule picks. A marked element that is no longer pinned loses the mark again.
 *
 * @param scope where the rule applies
 * @param roots elements to check
 * @param deep whether to check their descendants as well
 */
function fitScope(scope: Scope, roots: Iterable<Element>, deep = true): void {
	const box = scope.box()
	const check = (el: Element) => {
		if (!(el instanceof el.ownerDocument.defaultView!.HTMLElement) || el === scope.root || !scope.root.contains(el)) {
			return
		}
		const h = el as HTMLElement
		if (h.tagName === 'IFRAME') {
			embed(h as HTMLIFrameElement, box)
		}
		if (h.hasAttribute(FIT_ATTR)) {
			if (!pinned(h, box)) {
				h.removeAttribute(FIT_ATTR)
			}
			return
		}
		if (!pinned(h, box)) {
			return
		}
		const r = h.getBoundingClientRect()
		if (needsFit({ left: r.left, top: r.top, width: r.width, height: r.height }, box)) {
			h.setAttribute(FIT_ATTR, '')
		}
	}
	for (const root of roots) {
		check(root)
		if (deep) {
			root.querySelectorAll('*').forEach(check)
		}
	}
}

/**
 * The rule on our own frame.
 *
 * @param roots elements to check
 * @param deep whether to check their descendants as well
 */
export function fitIn(roots: Iterable<Element>, deep = true): void {
	const frame = frameElement()
	if (frame) {
		fitScope({ root: frame, box: () => paddingBox(frame) }, roots, deep)
	}
}

/**
 * Keeps a scope fitted. Mutation observer callbacks run before the next paint, so a newly
 * added area is fitted before it is ever drawn at the wrong height.
 *
 * @param scope where the rule applies
 * @param win the window whose size the scope follows
 */
function watch(scope: Scope, win: Window): void {
	const all = () => fitScope(scope, [scope.root])
	all()
	new MutationObserver((records) => {
		const added: Element[] = []
		for (const r of records) {
			r.addedNodes.forEach((n) => {
				if (n.nodeType === Node.ELEMENT_NODE) {
					added.push(n as Element)
				}
			})
		}
		if (added.length) {
			fitScope(scope, added)
		}
	}).observe(scope.root, { childList: true, subtree: true })
	// apps switch their layout by a class on the root (ONLYOFFICE: app-onlyoffice); class
	// changes deeper down are too frequent to rescan for and are caught by the next resize
	new MutationObserver(all).observe(scope.root, { attributes: true, attributeFilter: ['class'] })
	// a new window size changes the frame and every window-based height with it
	let queued = false
	win.addEventListener('resize', () => {
		if (!queued) {
			queued = true
			win.requestAnimationFrame(() => { queued = false; all() })
		}
	})
}

/**
 * Starts watching the frame.
 */
export function mountFrameFit(): void {
	const frame = frameElement()
	if (frame) {
		watch({ root: frame, box: () => paddingBox(frame) }, window)
	}
}
