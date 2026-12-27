/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { getLanguage, translate, translatePlural } from '@nextcloud/l10n'
import { shallowRef } from 'vue'
import { pageReady } from './dom'

type Vars = Record<string, string | number>

/** Every text ends up as text (Vue, textContent), never as HTML: escaping here would show "R&amp;D" for "R&D". */
const PLAIN = { escape: false, sanitize: false }

/**
 * The app bar stands before Nextcloud has loaded the translations. Whatever is rendered with t() or
 * n() depends on this value and is rendered again as soon as they are there.
 */
export const translated = shallowRef(false)
pageReady.then(() => {
	translated.value = true
})

export const t = (text: string, vars?: Vars): string => (void translated.value, translate('nxenhancer', text, vars, undefined, PLAIN))
export const n = (singular: string, plural: string, count: number, vars?: Vars): string => (void translated.value, translatePlural('nxenhancer', singular, plural, count, vars, PLAIN))
export const locale = (): string => document.documentElement.lang || getLanguage() || 'en'
