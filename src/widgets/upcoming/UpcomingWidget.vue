<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { CalEvent } from '../common/caldav'

import { generateUrl } from '@nextcloud/router'
import { watch } from 'vue'
import ItemRow from '../common/ItemRow.vue'
import WidgetBody from '../common/WidgetBody.vue'
import WidgetHead from '../common/WidgetHead.vue'
import { events } from '../common/caldav'
import { day0, dayText, eventHref, hm, sameDay } from '../common/days'
import { hiddenCalendars, isShown } from '../common/hiddenCalendars'
import { useLoader } from '../common/useLoader'
import { t } from '@/shared/l10n'

/** The next five events from tomorrow on; today is in the timeline of "Today". */
const LIMIT = 5
/** Most people have five events within two weeks; only a quiet calendar is asked for more. */
const RANGES = [14, 60]

const { data, loading, error, reload } = useLoader<CalEvent[]>(async () => {
	const from = day0(new Date(), 1)
	let list: CalEvent[] = []
	for (const days of RANGES) {
		// what started before tomorrow is already in "Today"
		list = (await events(from, day0(from, days), isShown)).filter((e) => e.start >= from)
		if (list.length >= LIMIT) {
			break
		}
	}
	return list.slice(0, LIMIT)
}, 5 * 60 * 1000, 'upcoming')
watch(hiddenCalendars, () => reload())

/**
 * Second line: day and time in words.
 *
 * @param e event
 */
function when(e: CalEvent): string {
	const day = dayText(e.start, new Date())
	if (e.allDay) {
		return t('{day}, all day', { day })
	}
	return sameDay(e.start, e.end)
		? t('{day}, {from} to {to}', { day, from: hm(e.start), to: hm(e.end) })
		: t('{day}, {from}', { day, from: hm(e.start) })
}
</script>

<template>
	<WidgetHead :more="{ label: t('Calendar'), href: generateUrl('/apps/calendar/') }" />
	<WidgetBody
		:loading="loading"
		:error="error"
		:empty="!data?.length"
		:emptyText="t('Nothing planned for the next weeks')"
		@retry="reload">
		<ul class="nxe-list">
			<ItemRow
				v-for="e in data ?? []"
				:key="e.id"
				:title="e.title"
				:sub="when(e)"
				:href="eventHref(e)">
				<template #icon>
					<b class="nxe-day">{{ e.start.getDate() }}</b>
				</template>
			</ItemRow>
		</ul>
	</WidgetBody>
</template>
