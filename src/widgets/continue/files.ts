/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { generateUrl } from '@nextcloud/router'
import { uid } from '../common/context'
import { dav, encodePath, ocs } from '@/shared/api'

export interface RecentFile { id: number, name: string, path: string, mime: string, modified: Date, preview: string | null, href: string }

const D = 'DAV:'
const OC = 'http://owncloud.org/ns'
const NC = 'http://nextcloud.org/ns'

/**
 * Files the user changed most recently (WebDAV SEARCH, own files only, no folders).
 *
 * @param limit
 */
export async function recentFiles(limit = 8): Promise<RecentFile[]> {
	const u = uid()
	const since = new Date(Date.now() - 60 * 86400000).toISOString()
	const body = `<?xml version="1.0"?>
<d:searchrequest xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns" xmlns:nc="http://nextcloud.org/ns">
<d:basicsearch><d:select><d:prop><oc:fileid/><d:displayname/><d:getcontenttype/><d:getlastmodified/><nc:has-preview/><d:resourcetype/></d:prop></d:select>
<d:from><d:scope><d:href>/files/${encodePath(u).replace(/&/g, '&amp;').replace(/</g, '&lt;')}</d:href><d:depth>infinity</d:depth></d:scope></d:from>
<d:where><d:and><d:not><d:is-collection/></d:not><d:gt><d:prop><d:getlastmodified/></d:prop><d:literal>${since}</d:literal></d:gt></d:and></d:where>
<d:orderby><d:order><d:prop><d:getlastmodified/></d:prop><d:descending/></d:order></d:orderby>
<d:limit><d:nresults>${limit}</d:nresults></d:limit></d:basicsearch></d:searchrequest>`
	const r = await dav('SEARCH', '/', body, { 'Content-Type': 'text/xml' })
	const doc = new DOMParser().parseFromString(r.text, 'application/xml')
	const out: RecentFile[] = []
	for (const res of [...doc.getElementsByTagNameNS(D, 'response')]) {
		const get = (ns: string, n: string) => res.getElementsByTagNameNS(ns, n)[0]?.textContent ?? ''
		const id = Number(get(OC, 'fileid'))
		const href = decodeURIComponent(get(D, 'href'))
		const path = href.replace(/^.*?\/remote\.php\/dav\/files\/[^/]+/, '')
		if (!Number.isInteger(id) || !path || path.endsWith('/')) {
			continue
		}
		out.push({
			id,
			name: get(D, 'displayname') || path.split('/').pop() || '',
			path,
			mime: get(D, 'getcontenttype'),
			modified: new Date(get(D, 'getlastmodified')),
			preview: get(NC, 'has-preview') === 'true' ? generateUrl('/core/preview?fileId={id}&x=320&y=240&a=1', { id }) : null,
			href: generateUrl('/f/{id}', { id }),
		})
	}
	return out
}

export interface Creator { app: string, label: string, extension: string, mimetypes: string[] }

/** "New …" entries every office integration registers (OnlyOffice, Collabora, Euro-Office, …). */
export async function creators(): Promise<Creator[]> {
	// @nc-compat 34-35: Files templates API v1
	const d = await ocs<Array<{ app?: unknown, label?: unknown, extension?: unknown, mimetypes?: unknown }>>('GET', 'apps/files/api/v1/templates')
	return (Array.isArray(d) ? d : []).filter((c) => typeof c.label === 'string' && typeof c.extension === 'string' && /^\.[a-z0-9]{1,8}$/i.test(c.extension as string))
		.map((c) => ({ app: String(c.app ?? ''), label: String(c.label), extension: String(c.extension), mimetypes: Array.isArray(c.mimetypes) ? c.mimetypes.map(String) : [] }))
}

/**
 * Validates a file name the user typed; returns the name with extension or null.
 *
 * @param input
 * @param extension
 */
export function fileName(input: string, extension: string): string | null {
	const base = input.trim().replace(/\s+/g, ' ')
	if (!base || base.length > 200 || /[/\\\0]/.test(base) || base === '.' || base === '..') {
		return null
	}
	return base.toLowerCase().endsWith(extension.toLowerCase()) ? base : base + extension
}

/**
 *
 * @param name
 */
export async function createFromTemplate(name: string): Promise<string> {
	const f = await ocs<{ fileid?: number }>('POST', 'apps/files/api/v1/templates/create', { filePath: '/' + name, templatePath: '', templateType: 'user' })
	return Number.isInteger(f?.fileid) ? generateUrl('/f/{id}?openfile=true', { id: f!.fileid! }) : generateUrl('/apps/files/')
}
