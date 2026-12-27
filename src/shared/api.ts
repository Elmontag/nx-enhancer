/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import axios from '@nextcloud/axios'
import { generateOcsUrl, generateRemoteUrl, generateUrl } from '@nextcloud/router'
import { pageReady } from './dom'

/**
 * All requests run in the browser with the signed-in user's own session, against
 * Nextcloud's public APIs. Nothing here can do more than the user can.
 */
const OCS_HEADERS = { 'OCS-APIRequest': 'true', Accept: 'application/json' }

/**
 *
 * @param method
 * @param path
 * @param data
 * @param signal
 */
export async function ocs<T = unknown>(method: string, path: string, data?: unknown, signal?: AbortSignal): Promise<T> {
	await pageReady // the web root is known only then
	const res = await axios.request({ method, url: generateOcsUrl(path), data, headers: OCS_HEADERS, signal })
	return res.data?.ocs?.data as T
}

/**
 *
 * @param method
 * @param path
 * @param data
 */
export async function app<T = unknown>(method: string, path: string, data?: unknown): Promise<T> {
	const res = await axios.request({ method, url: generateUrl(path), data, headers: { Accept: 'application/json' } })
	return res.data as T
}

export interface DavResponse { text: string, etag: string | null, status: number }

/**
 *
 * @param method
 * @param path
 * @param body
 * @param headers
 */
export async function dav(method: string, path: string, body?: string, headers: Record<string, string> = {}): Promise<DavResponse> {
	const url = generateRemoteUrl('dav') + path
	// Subscribed (webcal) calendars are only returned with their events when this header is present
	if (path.startsWith('/calendars/')) {
		headers = { 'X-NC-CalDAV-Webcal-Caching': 'On', ...headers }
	}
	const res = await axios.request({ method, url, data: body, headers, responseType: 'text', transformResponse: (d) => d })
	return { text: String(res.data ?? ''), etag: res.headers?.etag ?? null, status: res.status }
}

/**
 *
 * @param path
 */
export function encodePath(path: string): string {
	return path.split('/').map(encodeURIComponent).join('/')
}
