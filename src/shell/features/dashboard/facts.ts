/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * The line below the greeting: weather and the next event of today. Both are optional;
 * whatever is not installed, not set up or not reachable is simply left out.
 */

import { ocs } from '@/shared/api'
import { t } from '@/shared/l10n'

// ---------------------------------------------------------------- weather
export type Sky = 'sun' | 'moon' | 'cloud-sun' | 'cloud' | 'fog' | 'rain' | 'snow' | 'storm'
export interface Weather { degrees: number, text: string, sky: Sky }

/**
 * Plain words and an icon for a symbol code of api.met.no, e.g. "lightrainshowers_day".
 *
 * @param code symbol code
 */
export function describe(code: string): { text: string, sky: Sky } | null {
	const [name = '', time = ''] = code.toLowerCase().split('_')
	if (!name) {
		return null
	}
	if (name.includes('thunder')) {
		return { text: t('thunderstorm'), sky: 'storm' }
	}
	if (name.includes('sleet')) {
		return { text: t('sleet'), sky: 'snow' }
	}
	if (name.includes('snow')) {
		return { text: t('snow'), sky: 'snow' }
	}
	if (name.includes('rain')) {
		return { text: name.includes('showers') ? t('showers') : name.startsWith('light') ? t('light rain') : name.startsWith('heavy') ? t('heavy rain') : t('rain'), sky: 'rain' }
	}
	switch (name) {
		case 'clearsky': return time === 'night' ? { text: t('clear'), sky: 'moon' } : { text: t('sunny'), sky: 'sun' }
		case 'fair': return time === 'night' ? { text: t('mostly clear'), sky: 'moon' } : { text: t('mostly sunny'), sky: 'sun' }
		case 'partlycloudy': return { text: t('partly cloudy'), sky: 'cloud-sun' }
		case 'cloudy': return { text: t('cloudy'), sky: 'cloud' }
		case 'fog': return { text: t('foggy'), sky: 'fog' }
		default: return null
	}
}

interface Hour { time?: unknown, data?: { instant?: { details?: { air_temperature?: unknown } }, next_1_hours?: { summary?: { symbol_code?: unknown } }, next_6_hours?: { summary?: { symbol_code?: unknown } } } }

/** Weather at the place set in Nextcloud's weather status; null without a place. */
export async function weather(): Promise<Weather | null> {
	if (!await weatherPlace()) {
		return null
	}
	// @nc-compat 34-35: weather_status OCS API v1, hourly values as api.met.no sends them
	const hours = await ocs<Hour[]>('GET', 'apps/weather_status/api/v1/forecast')
	if (!Array.isArray(hours) || !hours.length) {
		return null
	}
	// the server caches the answer; take the hour that is running now
	const now = Date.now()
	const at = [...hours].reverse().find((x) => Date.parse(String(x.time)) <= now) ?? hours[0]!
	const degrees = Number(at.data?.instant?.details?.air_temperature)
	const sky = describe(String(at.data?.next_1_hours?.summary?.symbol_code ?? at.data?.next_6_hours?.summary?.symbol_code ?? ''))
	return Number.isFinite(degrees) && sky ? { degrees: Math.round(degrees), ...sky } : null
}

/** The place the person set for the weather, empty without one. */
export async function weatherPlace(): Promise<string> {
	const d = await ocs<{ address?: unknown }>('GET', 'apps/weather_status/api/v1/location')
	return typeof d?.address === 'string' ? d.address : ''
}

/**
 * Sets the place for the weather; the server looks it up.
 *
 * @param address town or address
 * @return whether the place was found
 */
export async function setWeatherPlace(address: string): Promise<boolean> {
	const d = await ocs<{ success?: unknown }>('PUT', 'apps/weather_status/api/v1/location', { address })
	return d?.success === true
}

// ---------------------------------------------------------------- next event
export interface NextEvent { title: string, start: Date, end: Date, join: string | null }

/** The event that runs now or starts next today; all-day events do not count. */
export async function nextEvent(): Promise<NextEvent | null> {
	// loaded on demand: the calendar code is only needed with the Calendar app
	const [{ events }, { widgetState }] = await Promise.all([import('@/widgets/common/caldav'), import('@/widgets/common/context')])
	const now = new Date()
	const hidden = widgetState().hiddenCalendars
	const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
	const list = (await events(now, midnight, (c) => c.enabled && !hidden.includes(c.key))).filter((e) => !e.allDay && e.start < midnight)
	// a meeting about to start matters more than the one that is still running
	const soon = list.find((e) => e.start > now && +e.start - +now < 15 * 60_000)
	const e = soon ?? list.find((x) => x.end > now)
	return e ? { title: e.title, start: e.start, end: e.end, join: e.link } : null
}
