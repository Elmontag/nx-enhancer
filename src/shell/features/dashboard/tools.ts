/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { getCurrentUser } from '@nextcloud/auth'
import axios from '@nextcloud/axios'
import { generateRemoteUrl } from '@nextcloud/router'
import { readShellState } from '../../state'
import { ocs } from '@/shared/api'
import { NC } from '@/shared/compat'
import { savePrefs } from '@/shared/prefs'

/**
 * A free name for an upload: "name (2).ext", "name (3).ext", … for the n-th attempt.
 *
 * @param name original file name
 * @param attempt 0 for the first attempt
 */
export function candidate(name: string, attempt: number): string {
	return attempt ? name.replace(/(\.[^.]*)?$/, (ext) => ` (${attempt + 1})${ext}`) : name
}

/**
 * Uploads files into the person's home folder, never overwriting: on a conflict the
 * next free name is used (If-None-Match: *).
 *
 * @param files files to upload
 * @param progress called after each file
 */
export async function upload(files: File[], progress: (done: number, failed: number) => void): Promise<{ done: number, failed: number }> {
	const uid = getCurrentUser()?.uid ?? ''
	let done = 0
	let failed = 0
	for (const f of files) {
		let ok = false
		for (let attempt = 0; attempt < 10 && !ok; attempt++) {
			const url = generateRemoteUrl('dav') + '/files/' + encodeURIComponent(uid) + '/' + encodeURIComponent(candidate(f.name, attempt))
			try {
				await axios.put(url, f, { headers: { 'If-None-Match': '*', 'Content-Type': f.type || 'application/octet-stream' } })
				ok = true
			} catch (e) {
				if ((e as { response?: { status?: number } }).response?.status !== 412) {
					break
				}
			}
		}
		if (ok) {
			done++
		} else {
			failed++
		}
		progress(done, failed)
	}
	return { done, failed }
}

interface Saved { until: number, prev: string, msg?: string }
const valid = (v: unknown): v is Saved => !!v && typeof (v as Saved).until === 'number' && typeof (v as Saved).prev === 'string'
/**
 * The running focus hour lives in the person's settings on the server: it ends on any device and
 * survives a logout. Versions before 1.3.1 kept it in this browser; it moves over once.
 */
let saved: Saved | null = (() => {
	const fromServer = readShellState()?.focus
	let legacy: unknown = null
	try {
		legacy = JSON.parse(localStorage.getItem('nxenhancer.focus') ?? 'null')
		localStorage.removeItem('nxenhancer.focus')
	} catch {
		// no storage
	}
	if (!valid(fromServer) && valid(legacy)) {
		savePrefs({ focus: [legacy] }, 0).catch(() => undefined)
		return legacy
	}
	return valid(fromServer) ? fromServer : null
})()
/**
 *
 */
function read(): Saved | null {
	return saved
}
/**
 *
 * @param v
 */
function write(v: Saved | null) {
	saved = v
	savePrefs({ focus: v ? [v] : [] }, 0).catch(() => undefined)
}

/** status: what others see; until: end of the focus hour, null without one */
export interface FocusState { status: string, until: Date | null }
const STATUSES = ['online', 'away', 'busy', 'dnd', 'invisible', 'offline']

// @nc-compat 34-35: user_status OCS API v1
/**
 * Focus = status "Do not disturb" for an hour; a focus that ran out is ended here.
 */
export async function focusState(): Promise<FocusState> {
	const st = await ocs<{ status?: string }>('GET', 'apps/user_status/api/v1/user_status')
	const saved = read()
	if (st?.status === 'dnd' && saved && saved.until < Date.now()) {
		write(null)
		await ocs('PUT', 'apps/user_status/api/v1/user_status/status', { statusType: saved.prev })
		return { status: saved.prev, until: null }
	}
	const on = st?.status === 'dnd'
	return { status: st?.status && STATUSES.includes(st.status) ? st.status : 'online', until: on && saved && saved.until > Date.now() ? new Date(saved.until) : null }
}

/**
 * Starts or ends the focus hour.
 *
 * @param on true to start
 * @param message status message shown to others while focussing
 */
export async function setFocus(on: boolean, message: (until: Date) => string): Promise<FocusState> {
	if (on) {
		const st = await ocs<{ status?: string }>('GET', 'apps/user_status/api/v1/user_status').catch(() => null)
		const until = Date.now() + 3600000
		const prev = st?.status && st.status !== 'dnd' && STATUSES.includes(st.status) ? st.status : 'online'
		const msg = message(new Date(until))
		write({ until, prev, msg })
		await ocs('PUT', 'apps/user_status/api/v1/user_status/status', { statusType: 'dnd' })
		// the message clears itself at the end of the hour
		await ocs('PUT', 'apps/user_status/api/v1/user_status/message/custom', { message: msg, clearAt: Math.round(until / 1000) }).catch(() => undefined)
		return { status: 'dnd', until: new Date(until) }
	}
	const saved = read()
	write(null)
	const st = await ocs<{ message?: string | null }>('PUT', 'apps/user_status/api/v1/user_status/status', { statusType: saved?.prev ?? 'online' })
	// only remove the message we set, never one the person wrote
	if (saved?.msg && st?.message === saved.msg) {
		await ocs('DELETE', 'apps/user_status/api/v1/user_status/message').catch(() => undefined)
	}
	return { status: saved?.prev ?? 'online', until: null }
}

/**
 * Do not disturb without an end, until switched off again.
 *
 * @param on true to start
 */
export async function setDnd(on: boolean): Promise<FocusState> {
	if (read()) {
		// the focus hour ends with its message, also when plain "do not disturb" follows
		await setFocus(false, () => '')
	}
	const statusType = on ? 'dnd' : 'online'
	await ocs('PUT', 'apps/user_status/api/v1/user_status/status', { statusType })
	return { status: statusType, until: null }
}

/**
 * Nextcloud's own dialog for status and message. It belongs to the status button of the
 * dashboard or, where that is switched off, to the entry in the account menu.
 *
 * @param done called when the dialog was closed
 */
export function openStatusDialog(done: () => void): void {
	const watch = () => {
		let open = false
		const timer = setInterval(() => {
			// @nc-compat 34-35: the status dialog is an NcModal with this class
			const there = !!document.querySelector('.set-status-modal')
			if (open && !there) {
				clearInterval(timer)
				done()
			}
			open ||= there
		}, 300)
		setTimeout(() => clearInterval(timer), 10 * 60_000)
	}
	const native = document.querySelector<HTMLElement>(NC.dashboardStatus)
	watch()
	if (native) {
		native.click()
		return
	}
	document.querySelector<HTMLElement>(NC.accountMenuButton)?.click()
	setTimeout(() => document.querySelector<HTMLElement>(NC.accountMenuStatus)?.click(), 300)
}
