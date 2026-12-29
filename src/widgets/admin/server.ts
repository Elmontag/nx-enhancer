/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * Admin data sources. The server checks the rights of every call; these widgets are only
 * offered to administrators.
 */

import axios from '@nextcloud/axios'
import { generateUrl } from '@nextcloud/router'
import { shared } from '../common/sources'
import { ocs } from '@/shared/api'

/* eslint-disable @typescript-eslint/no-explicit-any -- loosely typed server answers, read defensively */
export type ServerInfo = any

// @nc-compat 34-35: serverinfo API v1
export const serverInfo = (): Promise<ServerInfo> => shared('serverinfo', () => ocs<ServerInfo>('GET', 'apps/serverinfo/api/v1/info?skipApps=false&skipUpdate=false'))

export interface SetupCheck { name: string, severity: 'success' | 'info' | 'warning' | 'error', description: string }

const SETUP_KEY = 'nxenhancer.setupcheck'
let running: Promise<SetupCheck[]> | undefined

/**
 * Results of Nextcloud's setup checks (as on the admin overview), cached for 15 minutes per
 * session. The server may need most of a minute for them (it calls itself and the internet):
 * never more than one run at a time.
 *
 * @param fresh skip the cache
 */
export function setupChecks(fresh = false): Promise<SetupCheck[]> {
	running ??= runSetupChecks(fresh).finally(() => { running = undefined })
	return running
}

/**
 * The words of a text that may hold tags; no "<" is left. It is shown as text, never as HTML.
 *
 * @param s
 */
const plain = (s: string) => s.split('<').map((part, i) => i ? part.slice(part.indexOf('>') + 1) : part).join('')

/**
 *
 * @param fresh skip the cache
 */
async function runSetupChecks(fresh: boolean): Promise<SetupCheck[]> {
	const key = SETUP_KEY
	try {
		const c = fresh ? null : JSON.parse(sessionStorage.getItem(key) ?? 'null')
		if (c && Date.now() - c.at < 15 * 60000 && Array.isArray(c.list)) {
			return c.list
		}
	} catch {
		// nothing cached
	}
	// @nc-compat 34-35: grouped by category → id → { name, severity, description }
	const r = await axios.get(generateUrl('/settings/setupcheck'), { headers: { Accept: 'application/json' } })
	const list: SetupCheck[] = []
	for (const cat of Object.values((r.data ?? {}) as Record<string, Record<string, any>>)) {
		for (const c of Object.values(cat ?? {})) {
			if (c && typeof c.name === 'string') {
				list.push({ name: c.name, severity: c.severity, description: plain(String(c.description ?? '')).slice(0, 300) })
			}
		}
	}
	try {
		sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), list }))
	} catch {
		// private mode
	}
	return list
}

export interface LogEntry { level: number, app: string, message: string, time: Date }

/** Log entries of the last 24 hours, newest first (Logging app, at most 1000). */
export function logEntries(): Promise<LogEntry[]> {
	return shared('log', async () => {
		const since = Date.now() - 86400000
		const out: LogEntry[] = []
		for (let offset = 0; offset < 1000; offset += 200) {
			// @nc-compat 34-35: logreader web API (not OCS), returns { data: [...], remain }
			const r = await axios.get(generateUrl('/apps/logreader/api/log'), { params: { offset, count: 200 } })
			const list = (Array.isArray(r.data?.data) ? r.data.data : []) as Array<Record<string, unknown>>
			let older = false
			for (const e of list) {
				const time = new Date(String(e.time ?? ''))
				if (+time < since) {
					older = true
					break
				}
				out.push({ level: Number(e.level ?? 0), app: String(e.app ?? ''), message: String(e.message ?? '').slice(0, 500), time })
			}
			if (older || !r.data?.remain || !list.length) {
				break
			}
		}
		return out
	})
}

/**
 * Failed logins on the login page in the log, by account name and address.
 *
 * @param entries log entries
 */
export function failedLogins(entries: LogEntry[]): { count: number, addresses: number, top: string[] } {
	const names = new Map<string, number>()
	const ips = new Set<string>()
	let count = 0
	for (const e of entries) {
		const m = /^Login failed: '?(.+?)'?(?: disabled)? \(Remote IP: '?([^')]+)'?\)/.exec(e.message)
		if (!m) {
			continue
		}
		count++
		const name = m[1]!.slice(0, 40)
		names.set(name, (names.get(name) ?? 0) + 1)
		ips.add(m[2]!)
	}
	const top = [...names.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} (${v}×)`)
	return { count, addresses: ips.size, top }
}

/** Two-factor enforcement. @nc-compat 34-35: settings admin API */
export async function twoFactor(): Promise<{ enforced: boolean, groups: string[] } | null> {
	const r = await axios.get(generateUrl('/settings/api/admin/twofactorauth'), { headers: { Accept: 'application/json' } })
	return r.data && typeof r.data.enforced === 'boolean' ? { enforced: r.data.enforced, groups: Array.isArray(r.data.enforcedGroups) ? r.data.enforcedGroups.map(String) : [] } : null
}

/**
 * Key that bundles messages that only differ in numbers, ids, quoted values and paths.
 *
 * @param msg log message
 */
export function logKey(msg: string): string {
	return msg.replace(/[0-9a-f]{8,}|\d+/gi, '#').replace(/(["'])[^"']{0,200}\1/g, '…').replace(/\/\S+/g, '/…').slice(0, 160)
}
