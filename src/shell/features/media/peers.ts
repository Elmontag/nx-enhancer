/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { MediaState } from './protocol'

/** A page with media, as last heard of. */
export interface Peer {
	state: MediaState
	/** when its last message came */
	seen: number
	/** it was heard playing since this page was loaded */
	played: boolean
}

/**
 * Several pages can have media at once, e.g. a forgotten tab with a paused song. Each of them
 * reports regularly, so "the last message wins" would let the paused one hide the playing one.
 *
 * Order: the page under the stage while it plays, this page if it plays, another page that
 * plays, the paused page under the stage, this page with paused media, another page that was
 * paused while we watched.
 *
 * @param peers all pages with media, this one included
 * @param self host id of this page
 * @param owner host id of the page under the stage, if this page is on one
 */
export function pick(peers: Peer[], self: string, owner: string | null): Peer | null {
	const rank = (p: Peer): number => {
		// the page under the stage comes first while it plays – not when another one took over
		if (owner && p.state.host === owner) {
			return p.state.playing ? 5 : 2.5
		}
		const own = p.state.host === self
		if (p.state.playing) {
			return own ? 4 : 3
		}
		return own ? 2 : p.played ? 1 : 0
	}
	let best: Peer | null = null
	for (const p of peers) {
		const r = rank(p)
		if (r && (!best || r > rank(best) || (r === rank(best) && p.seen > best.seen))) {
			best = p
		}
	}
	return best
}
