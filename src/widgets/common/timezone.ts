/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * The time zone new events are written in, and its definition for the calendar object.
 * Loaded when an event is saved: the zone data is large.
 */

import { getTimezoneManager } from '@nextcloud/timezones'
import { ocs } from '@/shared/api'

export interface Zone { id: string, lines: string[] }

/**
 * The zone chosen in the Calendar app; "automatic" there means the one of this device.
 */
async function zoneId(): Promise<string> {
	const own = await ocs<{ timezone?: unknown }>('GET', 'apps/nxenhancer/api/v1/user/targets').then((r) => r?.timezone, () => '')
	return (typeof own === 'string' && own) || Intl.DateTimeFormat().resolvedOptions().timeZone
}

/**
 * Definition (VTIMEZONE) of a zone, null for UTC and for zones nobody knows.
 *
 * @param id name such as Europe/Berlin
 */
export function zone(id: string): Zone | null {
	const manager = getTimezoneManager()
	if (!manager.hasTimezoneForId('Europe/Berlin')) {
		manager.registerDefaultTimezones()
	}
	const tz = manager.getTimezoneForId(id)
	if (!tz || /^(utc|floating)$/i.test(tz.timezoneId)) {
		return null
	}
	// an old name may lead to a zone with another one: the event has to name what is defined
	return { id: tz.timezoneId, lines: tz.toICALJs().toString().split(/\r?\n/).filter(Boolean) }
}

/** The zone for events of this person, null if they have to be written in UTC. */
export async function eventZone(): Promise<Zone | null> {
	return zone(await zoneId())
}
