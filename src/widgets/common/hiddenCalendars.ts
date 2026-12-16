/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { Calendar } from './caldav'

import { ref } from 'vue'
import { widgetState } from './context'
import { savePrefs } from '@/shared/prefs'

/** Calendars the person hid on the start page. One choice for Today, Upcoming events and Tasks. */
export const hiddenCalendars = ref<string[]>([...widgetState().hiddenCalendars])

/**
 * Whether the widgets show a calendar: on in the Calendar app and not hidden here.
 *
 * @param c calendar
 */
export const isShown = (c: Calendar): boolean => c.enabled && !hiddenCalendars.value.includes(c.key)

/**
 * Hides or shows calendars; every widget that watches the list loads again.
 *
 * @param keys hidden calendar keys
 */
export async function setHiddenCalendars(keys: string[]): Promise<void> {
	hiddenCalendars.value = keys
	await savePrefs({ today_hidden_calendars: keys }).catch(() => undefined)
}
