/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest'
import { isPlainSvg } from '@/settings/components/shortcutImage'
import { about, mergeLayout, moveTo } from '@/shell/features/dashboard/catalog'

describe('customize dialog', () => {
	it('moves a widget to the place of another one', () => {
		expect(moveTo(['a', 'b', 'c'], 'a', 'c')).toEqual(['b', 'c', 'a'])
		expect(moveTo(['a', 'b', 'c'], 'c', 'a')).toEqual(['c', 'a', 'b'])
		expect(moveTo(['a', 'b'], 'x', 'a')).toEqual(['a', 'b'])
	})
	it('keeps widgets of switched-off apps in the stored layout', () => {
		expect(mergeLayout(['b', 'a'], ['a', 'gone', 'c'], ['a', 'b', 'c'])).toEqual(['b', 'a', 'gone'])
	})
	it('tells apart widgets with the same name by their app', () => {
		const apps = [{ id: 'calendar', app: 'calendar', name: 'Kalender', href: '', icon: '', order: 1, unread: 0, active: false }]
		const info = { id: 'calendar', title: 'Upcoming events', iconClass: '', iconUrl: 'https://cloud.example/apps/calendar/img/calendar.svg' }
		expect(about(info, apps)).toContain('Kalender')
		expect(about({ ...info, id: 'nxenhancer-upcoming' }, apps)).not.toContain('Kalender')
		expect(about({ ...info, iconUrl: '/custom_apps/calendar/img/x.svg' }, apps)).toContain('Kalender')
		expect(about({ ...info, id: 'calendarToday', iconUrl: '' }, apps)).toContain('Kalender')
		expect(about({ ...info, id: 'other', iconUrl: '' }, apps)).toBe('')
	})
})

describe('plain drawings', () => {
	it('recognizes drawings without a colour of their own', () => {
		expect(isPlainSvg('<svg><path d="M0 0"/></svg>')).toBe(true)
		expect(isPlainSvg('<svg fill="none" stroke="currentColor"><path fill="#000"/></svg>')).toBe(true)
		expect(isPlainSvg('<svg><path fill="#e30613"/></svg>')).toBe(false)
		expect(isPlainSvg('<svg><style>.a{fill:#e30613}</style></svg>')).toBe(false)
		expect(isPlainSvg('<svg><path fill="url(#a)"/></svg>')).toBe(false)
	})
})
