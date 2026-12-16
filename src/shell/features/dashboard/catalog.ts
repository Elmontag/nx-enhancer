/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { PanelInfo } from './panels'
import type { NavApp } from '@/shared/types'

import { loadState } from '@nextcloud/initial-state'
import { ADMIN_WIDGETS } from './panels'
import { t } from '@/shared/l10n'

/** A widget of ours that is not offered, because none of the apps it needs is enabled. */
export interface Unavailable { id: string, title: string, needs: string[] }

const ABOUT: Record<string, () => string> = {
	'nxenhancer-today': () => t('Your day as a timeline'),
	'nxenhancer-capture': () => t('Write something down in one line'),
	'nxenhancer-upcoming': () => t('The next events from tomorrow on'),
	'nxenhancer-tasks': () => t('Open tasks to tick off'),
	'nxenhancer-inbox': () => t('Invitations, chats, forms and notifications'),
	'nxenhancer-continue': () => t('What you worked on last'),
	'nxenhancer-notes': () => t('Your latest notes'),
	'nxenhancer-favorites': () => t('Files and folders with a star'),
	'nxenhancer-storage': () => t('How much space is left'),
	'nxenhancer-actions': () => t('Shortcuts into the administration'),
	'nxenhancer-health': () => t('Updates, setup warnings and load'),
	'nxenhancer-security': () => t('Sign-ins, certificates and protection'),
	'nxenhancer-log': () => t('Errors of the last 24 hours'),
	'nxenhancer-design': () => t('Change the theme template'),
	'nxenhancer-accounts': () => t('Who is active, who uses how much'),
	'nxenhancer-cloudstorage': () => t('Space on the server'),
	'nxenhancer-broadcast': () => t('Send a notification to people or groups'),
}

/** Names of the apps our widgets draw on; they may not be installed, so the server cannot name them. */
const APPS: Record<string, () => string> = {
	calendar: () => t('Calendar'),
	tasks: () => t('Tasks'),
	deck: () => t('Deck'),
	notes: () => t('Notes'),
	spreed: () => t('Talk'),
	forms: () => t('Forms'),
	notifications: () => t('Notifications'),
	activity: () => t('Activity'),
	logreader: () => t('Log Reader'),
}

export const nameOfApp = (id: string): string => APPS[id]?.() ?? id
export const isOurs = (id: string): boolean => id.startsWith('nxenhancer-')
export const isAdminWidget = (id: string): boolean => ADMIN_WIDGETS.includes(id)

/**
 * One line that tells what a widget is: for ours what it shows, for others the app they come from –
 * several widgets can have the same name.
 *
 * @param info the widget
 * @param apps apps of the navigation
 */
export function about(info: PanelInfo, apps: NavApp[]): string {
	if (isOurs(info.id)) {
		return ABOUT[info.id]?.() ?? ''
	}
	// the icon lies in the folder of its app; without one the id starts with the app's ("deckToday")
	const app = /\/(?:custom_)?apps[^/]*\/([a-z0-9_.-]+)\//.exec(info.iconUrl)?.[1]
		?? apps.map((a) => a.app).filter((a) => a && info.id.toLowerCase().startsWith(a)).sort((a, b) => b.length - a.length)[0]
		?? ''
	const name = apps.find((a) => a.id === app || a.app === app)?.name ?? APPS[app]?.()
	return name ? t('from {app}', { app: name }) : ''
}

/** Our widgets that cannot be used right now, as the server reports them. */
export function unavailable(): Unavailable[] {
	const raw = loadState<{ unavailable?: unknown }>('nxenhancer', 'widgets', {}).unavailable
	return (Array.isArray(raw) ? raw as Array<Partial<Unavailable>> : [])
		.filter((x) => typeof x?.id === 'string' && typeof x.title === 'string' && Array.isArray(x.needs))
		.map((x) => ({ id: x.id!, title: x.title!, needs: x.needs!.map(String) }))
}

/**
 * The layout to store: the chosen order, then everything the dialog does not show (widgets of
 * apps that are switched off at the moment), so that it comes back with its app.
 *
 * @param order chosen widgets in their order
 * @param before stored layout
 * @param known ids of all widgets that can be chosen now
 */
export function mergeLayout(order: string[], before: string[], known: string[]): string[] {
	return [...order, ...before.filter((id) => !known.includes(id) && !order.includes(id))]
}

/**
 * Moves a widget before or after its neighbour of the same kind (start page or administration).
 *
 * @param order all chosen widgets
 * @param id the widget to move
 * @param to the widget whose place it takes
 */
export function moveTo(order: string[], id: string, to: string): string[] {
	const from = order.indexOf(id)
	const target = order.indexOf(to)
	if (from < 0 || target < 0 || from === target) {
		return order
	}
	const rest = order.filter((x) => x !== id)
	rest.splice(rest.indexOf(to) + (from < target ? 1 : 0), 0, id)
	return rest
}
