/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import axios from '@nextcloud/axios'
import { generateUrl } from '@nextcloud/router'

const H = { 'OCS-APIRequest': 'true', Accept: 'application/json' }

export interface Board { id: number, title: string, owner: string }

interface RawBoard { id?: unknown, title?: unknown, archived?: unknown, deletedAt?: unknown, owner?: string | { uid?: unknown }, permissions?: { PERMISSION_EDIT?: unknown } }
interface RawStack { id?: unknown, title?: unknown, order?: unknown }

// @nc-compat 34-35: Deck REST API v1.0
/** Boards the person may add cards to. */
export async function boards(): Promise<Board[]> {
	const list = (await axios.get(generateUrl('/apps/deck/api/v1.0/boards'), { headers: H })).data as RawBoard[]
	return (Array.isArray(list) ? list : [])
		.filter((b) => Number.isInteger(b.id) && !b.archived && !b.deletedAt && b.permissions?.PERMISSION_EDIT !== false)
		.map((b) => ({ id: b.id as number, title: String(b.title ?? ''), owner: String((typeof b.owner === 'object' ? b.owner?.uid : b.owner) ?? '') }))
}

/**
 * The board for a new card: the chosen one, else the first of the person's own. Only without any
 * of their own it is a shared one.
 *
 * @param list boards the person may edit
 * @param chosen id of the chosen board, 0 for none
 * @param me id of the person
 */
export function pickBoard(list: Board[], chosen: number, me: string): Board | null {
	return list.find((b) => b.id === chosen) ?? list.find((b) => b.owner === me) ?? list[0] ?? null
}

/**
 * A new card in the first list of a board; null if the board has no list.
 *
 * @param board board
 * @param title card title
 * @param due due date or null
 * @param allDay whether only the day counts; the card is then due when it ends
 */
export async function createCard(board: Board, title: string, due: Date | null, allDay: boolean): Promise<{ href: string, place: string } | null> {
	const id = board.id
	const stacks = (await axios.get(generateUrl('/apps/deck/api/v1.0/boards/{id}/stacks', { id }), { headers: H })).data as RawStack[]
	const stack = (Array.isArray(stacks) ? stacks : []).filter((s) => Number.isInteger(s.id)).sort((a, b) => Number(a.order) - Number(b.order))[0]
	if (!stack) {
		return null
	}
	const at = due && allDay ? new Date(due.getFullYear(), due.getMonth(), due.getDate(), 23, 59) : due
	const card = (await axios.post(generateUrl('/apps/deck/api/v1.0/boards/{id}/stacks/{stack}/cards', { id, stack: stack.id as number }), { title: title.slice(0, 255), type: 'plain', order: 999, duedate: at ? at.toISOString() : null }, { headers: H })).data as { id?: unknown }
	return {
		href: Number.isInteger(card?.id) ? generateUrl('/apps/deck/board/{id}/card/{card}', { id, card: card.id as number }) : generateUrl('/apps/deck/board/{id}', { id }),
		place: board.title + ' › ' + String(stack.title ?? ''),
	}
}
