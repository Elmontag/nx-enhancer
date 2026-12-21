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

/** Colours a picture of a design is drawn in; '' where unknown. */
export interface Colours { primary: string, background: string }

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i

/**
 * The last value of a custom property in CSS, if it is a plain colour (#rgb or #rrggbb).
 *
 * @param css stylesheet
 * @param names properties to look for, the first one found wins
 */
function lastColour(css: string, names: string[]): string {
	// comments could hold anything, also a property name
	const plain = css.replace(/\/\*[\s\S]*?\*\//g, '')
	for (const name of names) {
		const found = [...plain.matchAll(new RegExp(`${name}\\s*:\\s*([^;}!]+)`, 'gi'))].map((m) => m[1]!.trim()).filter((v) => HEX.test(v))
		if (found.length) {
			const v = found.at(-1)!.toLowerCase()
			return v.length === 4 ? '#' + [...v.slice(1)].map((c) => c + c).join('') : v
		}
	}
	return ''
}

/**
 * Colours of an own design for its picture: what its CSS sets itself, else those of its base,
 * else Nextcloud's own. Never those of the design that is active right now.
 *
 * @param design the own design
 * @param templates bundled templates
 * @param nextcloud Nextcloud's colours without any design
 */
export function ownColours(design: OwnDesign, templates: Template[], nextcloud: Colours): Colours {
	const base = templates.find((x) => x.id === design.base) ?? nextcloud
	return {
		primary: lastColour(design.css, ['--color-primary-element', '--color-primary']) || base.primary,
		background: lastColour(design.css, ['--color-background-plain']) || base.background,
	}
}
