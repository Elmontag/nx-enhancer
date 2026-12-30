/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { panels } from './panels'

/**
 * Widgets in the header. Nextcloud keeps its card (hidden by the styles), so choice, order and
 * its own dialog work as before; only the content our widget renders into moves to its place in
 * the header, together with the extras of the card head. Chosen as a card again, both go back.
 */
interface Moved { panel: HTMLElement, body: HTMLElement, from: HTMLElement }
const moved = new Map<string, Moved>()

/**
 * Brings the header in line with the marks of the cards; called whenever the dashboard changed.
 *
 * @param dash the dashboard
 */
export function fillHead(dash: HTMLElement): void {
	const cards = new Map(panels().map((p) => [p.dataset.nxeId ?? '', p]))
	for (const slot of dash.querySelectorAll<HTMLElement>('.nxe-hero__slot')) {
		const id = slot.dataset.for ?? ''
		const card = cards.get(id)
		const wanted = card?.dataset.nxeSize === 't'
		const here = moved.get(id)
		if (here && (!wanted || here.panel !== card || !here.body.isConnected)) {
			const extras = slot.querySelector<HTMLElement>(':scope > .nxe-ph')
			if (here.panel.isConnected) {
				here.from.append(here.body)
				if (extras) {
					here.panel.querySelector(':scope > .panel--header')?.append(extras)
				}
			} else {
				here.body.remove()
				extras?.remove()
			}
			moved.delete(id)
		}
		if (wanted && !moved.has(id)) {
			const body = card!.querySelector<HTMLElement>('[data-nxe-widget]')
			if (!body?.parentElement) {
				continue
			}
			moved.set(id, { panel: card!, body, from: body.parentElement })
			const extras = card!.querySelector<HTMLElement>(':scope > .panel--header > .nxe-ph')
			slot.setAttribute('role', 'region')
			slot.setAttribute('aria-label', card!.querySelector('.panel--header h2')?.textContent?.trim() ?? '')
			slot.append(body, ...(extras ? [extras] : []))
		}
		if (!moved.has(id) && slot.hasAttribute('role')) {
			slot.removeAttribute('role')
			slot.removeAttribute('aria-label')
		}
	}
}
