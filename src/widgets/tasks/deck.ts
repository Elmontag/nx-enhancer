/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import axios from '@nextcloud/axios'
import { generateUrl } from '@nextcloud/router'
import { ocs } from '@/shared/api'

export interface DeckCard { id: number, title: string, due: Date | null, board: string, href: string }

interface RawCard { id?: unknown, title?: unknown, duedate?: unknown, boardId?: unknown, done?: unknown, archived?: unknown, board?: { id?: unknown, title?: unknown } }

/** Cards relevant for the person that are overdue or due today or tomorrow (Deck's own overview). */
export async function dueCards(): Promise<DeckCard[]> {
	// @nc-compat 34-35: Deck 1.15+ offers the upcoming overview over OCS
	const d = await ocs<Record<string, RawCard[]>>('GET', 'apps/deck/api/v1.0/overview/upcoming')
	const list = [...(d?.overdue ?? []), ...(d?.today ?? []), ...(d?.tomorrow ?? [])]
	return list.filter((c) => Number.isInteger(c.id) && !c.done && !c.archived).map((c) => {
		const boardId = Number(c.board?.id ?? c.boardId)
		return {
			id: Number(c.id),
			title: String(c.title ?? ''),
			due: typeof c.duedate === 'string' ? new Date(c.duedate) : null,
			board: String(c.board?.title ?? ''),
			href: generateUrl(Number.isInteger(boardId) ? `/apps/deck/board/${boardId}/card/${Number(c.id)}` : '/apps/deck/'),
		}
	})
}

/**
 *
 * @param id
 */
export async function markDone(id: number): Promise<void> {
	await axios.put(generateUrl(`/apps/deck/cards/${encodeURIComponent(String(id))}/done`))
}
