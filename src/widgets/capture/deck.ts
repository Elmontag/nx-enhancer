/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import axios from '@nextcloud/axios'
import { generateUrl } from '@nextcloud/router'

const H = { 'OCS-APIRequest': 'true', Accept: 'application/json' }

// @nc-compat 34-35: Deck REST API v1.0
/**
 * A new card in the first list of the person's first board they may edit.
 *
 * @param title card title
 * @param due due date or null
 */
export async function createCard(title: string, due: Date | null): Promise<string> {
	const boards = (await axios.get(generateUrl('/apps/deck/api/v1.0/boards'), { headers: H })).data as Array<{ id?: unknown, archived?: unknown, permissions?: { PERMISSION_EDIT?: unknown } }>
	const board = (Array.isArray(boards) ? boards : []).find((b) => Number.isInteger(b.id) && !b.archived && b.permissions?.PERMISSION_EDIT !== false)
	if (!board) {
		throw new Error('no board')
	}
	const id = board.id as number
	const stacks = (await axios.get(generateUrl('/apps/deck/api/v1.0/boards/{id}/stacks', { id }), { headers: H })).data as Array<{ id?: unknown, order?: unknown }>
	const stack = (Array.isArray(stacks) ? stacks : []).filter((s) => Number.isInteger(s.id)).sort((a, b) => Number(a.order) - Number(b.order))[0]
	if (!stack) {
		throw new Error('no list')
	}
	const card = (await axios.post(generateUrl('/apps/deck/api/v1.0/boards/{id}/stacks/{stack}/cards', { id, stack: stack.id as number }), { title: title.slice(0, 255), type: 'plain', order: 999, duedate: due ? due.toISOString() : null }, { headers: H })).data as { id?: unknown }
	return Number.isInteger(card?.id) ? generateUrl('/apps/deck/board/{id}/card/{card}', { id, card: card.id as number }) : generateUrl('/apps/deck/board/{id}', { id })
}
