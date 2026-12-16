/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import axios from '@nextcloud/axios'
import { generateUrl } from '@nextcloud/router'
import { t } from '@/shared/l10n'

export const MAX_ICON_BYTES = 2 * 1024 * 1024

/**
 * Whether a drawing has no colour of its own: only black, white or the text colour.
 *
 * @param svg text of the file
 */
export function isPlainSvg(svg: string): boolean {
	const colors = [...svg.matchAll(/(?:fill|stroke|stop-color|[\s;"'{]color)\s*[:=]\s*["']?\s*([^"';}>]+)/gi)].map((m) => m[1]!.trim().toLowerCase())
	return colors.every((c) => /^(none|transparent|inherit|currentcolor|black|white|#0{3,4}|#0{6}|#f{3,4}|#f{6}|#f{8}|rgb\(0, ?0, ?0\))$/.test(c))
}

/**
 * Uploads the picture of a shared shortcut.
 *
 * @param file picture
 * @return its id for the field "image"
 * @throws {Error} with a text for the person
 */
export async function uploadIcon(file: File): Promise<string> {
	const data = new FormData()
	data.append('icon', file)
	try {
		const r = await axios.post<{ id: string }>(generateUrl('/apps/nxenhancer/admin/shortcut-icon'), data)
		return r.data.id
	} catch (e) {
		const res = (e as { response?: { status?: number, data?: { message?: string } } }).response
		const why = res?.status === 400 ? res.data?.message ?? '' : ''
		const tag = /^contains (<[^>]+>)/.exec(why)?.[1]
		if (tag) {
			throw new Error(t('This SVG file contains {element}, which icons may not use. Save it as PNG instead.', { element: tag }), { cause: e })
		}
		if (why.includes('outside')) {
			throw new Error(t('This SVG file loads something from outside. Save it as PNG instead.'), { cause: e })
		}
		throw new Error(why ? t('This file cannot be used as a picture.') : t('The picture could not be uploaded. Please try again.'), { cause: e })
	}
}
