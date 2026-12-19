/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/** What the footer of the settings shows, from lib/Service/AboutService.php. */
export interface About { version: string, source: string | null, donation: { url: string, title: string } | null }

/** One entry of js/nxenhancer-credits.json, written by tools/credits.mjs. */
export interface Credit { name: string, version?: string, license: string, by: string, home?: string }

/**
 * An address for a link, or undefined; only https, nothing that could leave the attribute.
 *
 * @param u address from the server or the credits
 */
export const safeHttps = (u: unknown): string | undefined => (typeof u === 'string' && /^https:\/\/[^\s"'<>\\]+$/.test(u) ? u : undefined)
