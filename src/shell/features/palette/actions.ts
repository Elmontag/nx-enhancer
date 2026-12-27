/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * Things to do from the palette, not only places to go. Every action uses a public
 * API with the person's own session; actions for apps that are not enabled for
 * them do not appear.
 */

import type { Component } from 'vue'
import type { ShortcutStore } from '../shortcuts/store'

import axios from '@nextcloud/axios'
import { generateUrl } from '@nextcloud/router'
import { BellOff, Bookmark, BookmarkX, CalendarPlus, Circle, CircleDot, CircleMinus, EyeOff, ListTodo, Moon, NotebookPen, Sun, SunMoon } from 'lucide-vue-next'
import { currentPage, pageTitle } from '../shortcuts/store'
import { ocs } from '@/shared/api'
import { locale, t } from '@/shared/l10n'

export interface Action {
	id: string
	label: string
	hint?: string
	icon: Component
	keywords: string
	/** what to show afterwards; a link to open the result if there is one */
	run: () => Promise<{ message: string, href?: string, reload?: boolean } | void>
}

export interface ActionContext {
	text: string
	enabled: Record<string, boolean>
	shortcuts: ShortcutStore | null
	now?: Date
}

/**
 *
 * @param d
 * @param allDay
 */
function when(d: Date, allDay: boolean) {
	return allDay
		? d.toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' })
		: d.toLocaleString(locale(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

/**
 * "Create …" actions for typed text, with the date read from the text.
 *
 * @param ctx
 */
export async function createActions(ctx: ActionContext): Promise<Action[]> {
	const text = ctx.text.trim()
	if (text.length < 2) {
		return []
	}
	const { parseCapture } = await import('../../../widgets/capture/parse')
	const p = parseCapture(text, ctx.now)
	const out: Action[] = []
	const caldav = () => import('../../../widgets/common/caldav')
	if (ctx.enabled.calendar) {
		out.push({
			id: 'create-event',
			label: t('New event: {title}', { title: p.title }),
			hint: p.at ? when(p.at, p.allDay) : t('today, all day'),
			icon: CalendarPlus,
			keywords: '',
			run: async () => {
				const c = await caldav()
				const cal = await c.eventCalendar()
				if (!cal) {
					throw new Error('no calendar')
				}
				await c.createItem(cal, 'VEVENT', p.title, p.at ?? new Date(), p.at ? p.allDay : true)
				return { message: t('Event saved in “{place}”.', { place: cal.name }), href: generateUrl('/apps/calendar/') }
			},
		})
	}
	if (ctx.enabled.tasks) {
		out.push({
			id: 'create-task',
			label: t('New task: {title}', { title: p.title }),
			hint: p.at ? t('due {date}', { date: when(p.at, p.allDay) }) : undefined,
			icon: ListTodo,
			keywords: '',
			run: async () => {
				const c = await caldav()
				const list = await c.taskList(t('Tasks'))
				await c.createItem(list, 'VTODO', p.title, p.at, p.allDay)
				return { message: t('Task saved in “{place}”.', { place: list.name }), href: generateUrl('/apps/tasks/') }
			},
		})
	}
	if (ctx.enabled.notes) {
		out.push({
			id: 'create-note',
			label: t('New note: {title}', { title: text.slice(0, 60) }),
			icon: NotebookPen,
			keywords: '',
			run: async () => {
				const r = await axios.post(generateUrl('/apps/notes/api/v1/notes'), { title: text.slice(0, 100), content: text })
				return { message: t('Note saved.'), href: generateUrl('/apps/notes/note/{id}', { id: Number(r.data?.id) || 0 }) }
			},
		})
	}
	return out
}

const STATUS: Array<{ id: string, label: () => string, icon: Component, words: string }> = [
	{ id: 'online', label: () => t('Set status: Online'), icon: Circle, words: 'online available status' },
	{ id: 'away', label: () => t('Set status: Away'), icon: CircleMinus, words: 'away pause break status' },
	{ id: 'busy', label: () => t('Set status: Busy'), icon: CircleDot, words: 'busy meeting status' },
	{ id: 'dnd', label: () => t('Set status: Do not disturb'), icon: BellOff, words: 'do not disturb dnd focus quiet status' },
	{ id: 'invisible', label: () => t('Set status: Invisible'), icon: EyeOff, words: 'invisible offline hidden status' },
]

const THEMES: Array<{ id: 'light' | 'dark' | 'default', label: () => string, icon: Component, words: string }> = [
	{ id: 'light', label: () => t('Appearance: light'), icon: Sun, words: 'theme light bright appearance hell' },
	{ id: 'dark', label: () => t('Appearance: dark'), icon: Moon, words: 'theme dark night appearance dunkel' },
	{ id: 'default', label: () => t('Appearance: like the system'), icon: SunMoon, words: 'theme system auto appearance' },
]

/**
 * Actions that do not need typed text; filtered by the query like everything else.
 *
 * @param ctx
 */
export function standardActions(ctx: ActionContext): Action[] {
	const out: Action[] = []
	const sh = ctx.shortcuts
	if (sh) {
		const url = currentPage()
		if (sh.has(url)) {
			const own = sh.state.own.find((x) => x.url === url)!
			out.push({ id: 'unpin-page', label: t('Remove shortcut to this page'), icon: BookmarkX, keywords: 'shortcut bookmark favorite remove lesezeichen', run: async () => { await sh.remove(own.id); return { message: t('Shortcut removed.') } } })
		} else if (sh.canAdd.value) {
			out.push({ id: 'pin-page', label: t('Add a shortcut to this page'), hint: pageTitle(), icon: Bookmark, keywords: 'shortcut bookmark favorite pin page lesezeichen merken', run: async () => { await sh.add(url, pageTitle()); return { message: t('Shortcut added to the rail.') } } })
		}
	}
	if (ctx.enabled.user_status) {
		for (const s of STATUS) {
			out.push({
				id: 'status-' + s.id,
				label: s.label(),
				icon: s.icon,
				keywords: s.words,
				run: async () => {
					// @nc-compat 34-35: user_status OCS API v1
					await ocs('PUT', 'apps/user_status/api/v1/user_status/status', { statusType: s.id })
					return { message: t('Status changed.') }
				},
			})
		}
	}
	if (ctx.enabled.theming) {
		for (const th of THEMES) {
			out.push({
				id: 'theme-' + th.id,
				label: th.label(),
				icon: th.icon,
				keywords: th.words,
				run: async () => {
					// @nc-compat 34-35: theming personal theme API (enable one theme, the others of its type switch off)
					await ocs('PUT', `apps/theming/api/v1/theme/${th.id}/enable`)
					return { message: t('Appearance changed.'), reload: true }
				},
			})
		}
	}
	return out
}

/**
 *
 * @param a
 * @param q
 */
export function matchAction(a: Action, q: string): boolean {
	if (!q) {
		return false // without a query the palette shows places, not actions
	}
	const hay = (a.label + ' ' + a.keywords).toLowerCase()
	return q.toLowerCase().split(/\s+/).every((w) => hay.includes(w))
}
