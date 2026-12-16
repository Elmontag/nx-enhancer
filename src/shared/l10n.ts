/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { getLanguage, translate, translatePlural } from '@nextcloud/l10n'

type Vars = Record<string, string | number>

/** Every text ends up as text (Vue, textContent), never as HTML: escaping here would show "R&amp;D" for "R&D". */
const PLAIN = { escape: false, sanitize: false }

export const t = (text: string, vars?: Vars): string => translate('nxenhancer', text, vars, undefined, PLAIN)
export const n = (singular: string, plural: string, count: number, vars?: Vars): string => translatePlural('nxenhancer', singular, plural, count, vars, PLAIN)
export const locale = (): string => document.documentElement.lang || getLanguage() || 'en'
