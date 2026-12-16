/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { ocs } from '@/shared/api'

export interface Account { id: string, name: string, used: number, quota: number, lastLogin: number, enabled: boolean }

/**
 * All accounts with usage, page by page (admin API; the server checks the rights).
 *
 * @param max
 */
export async function accounts(max = 2000): Promise<Account[]> {
	const out: Account[] = []
	for (let offset = 0; offset < max; offset += 500) {
		const d = await ocs<{ users?: Record<string, Record<string, any>> }>('GET', `cloud/users/details?limit=500&offset=${offset}`) // eslint-disable-line @typescript-eslint/no-explicit-any
		const list = Object.values(d?.users ?? {})
		for (const u of list) {
			out.push({
				id: String(u.id ?? ''),
				name: String(u.displayname || u.id || ''),
				used: Number(u.quota?.used ?? 0),
				quota: Number(u.quota?.quota ?? -3),
				lastLogin: Number(u.lastLogin ?? 0),
				enabled: u.enabled !== false,
			})
		}
		if (list.length < 500) {
			break
		}
	}
	return out
}

/**
 *
 * @param group
 */
export async function groupMembers(group: string): Promise<string[]> {
	const d = await ocs<{ users?: string[] }>('GET', `cloud/groups/${encodeURIComponent(group)}/users`)
	return (d?.users ?? []).filter((x) => typeof x === 'string')
}

/**
 *
 */
export async function allUserIds(): Promise<string[]> {
	const out: string[] = []
	for (let offset = 0; offset < 100000; offset += 500) {
		const d = await ocs<{ users?: string[] }>('GET', `cloud/users?limit=500&offset=${offset}`)
		const list = (d?.users ?? []).filter((x) => typeof x === 'string')
		out.push(...list)
		if (list.length < 500) {
			break
		}
	}
	return out
}

/**
 *
 */
export async function groups(): Promise<string[]> {
	const d = await ocs<{ groups?: string[] }>('GET', 'cloud/groups?limit=500')
	return (d?.groups ?? []).filter((x) => typeof x === 'string')
}
