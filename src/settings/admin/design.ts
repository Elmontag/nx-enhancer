/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { t } from '@/shared/l10n'

/** A bundled template as the server describes it. */
export interface Template { id: string, name: string, description: string, primary: string, background: string }

/** An own design: a bundled template as base (or none) plus own CSS. */
export interface OwnDesign { id: string, name: string, base: string, css: string }

/** As many as the server takes (Schema::OWN_DESIGNS_MAX). */
export const OWN_MAX = 8
export const OWN_ID = /^own-[a-z0-9]{6,32}$/

/**
 * Own designs out of the stored value; anything malformed is left out.
 *
 * @param value theme_own as the server sends it
 */
export function ownDesigns(value: unknown): OwnDesign[] {
	return (Array.isArray(value) ? value : [])
		.filter((d): d is Record<string, unknown> => typeof d === 'object' && d !== null && OWN_ID.test(String(d.id)))
		.map((d) => ({ id: String(d.id), name: String(d.name ?? ''), base: String(d.base ?? ''), css: String(d.css ?? '') }))
}

/**
 * A new own design on the given base, with a name not yet taken.
 *
 * @param taken designs that exist
 * @param base bundled template to start from, '' for none
 */
export function newDesign(taken: OwnDesign[], base: string): OwnDesign {
	const bytes = crypto.getRandomValues(new Uint8Array(6))
	const id = 'own-' + [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
	const names = new Set(taken.map((d) => d.name))
	let name = t('Own design')
	for (let i = 2; names.has(name); i++) {
		name = t('Own design') + ' ' + i
	}
	return { id, name, base, css: '' }
}
