<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { Calendar, CalEvent } from '../common/caldav'

import { generateUrl } from '@nextcloud/router'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import WidgetBody from '../common/WidgetBody.vue'
import WidgetHead from '../common/WidgetHead.vue'
import CalendarFilter from './CalendarFilter.vue'
import Ribbon from './Ribbon.vue'
import { calendars, events } from '../common/caldav'
import { day0, eventHref } from '../common/days'
import { hiddenCalendars, isShown, setHiddenCalendars } from '../common/hiddenCalendars'
import { useLoader } from '../common/useLoader'
import { n, t } from '@/shared/l10n'

/** Today as one timeline. What comes after today is in "Upcoming events", tasks have a widget of their own. */
const { data, loading, error, reload } = useLoader<{ evs: CalEvent[], cals: Calendar[] }>(async () => {
	const now = new Date()
	const [cals, evs] = await Promise.all([calendars(), events(day0(now), day0(now, 1), isShown)])
	return { evs, cals }
}, 5 * 60 * 1000)
watch(hiddenCalendars, () => reload())

const now = ref(new Date())
const timer = setInterval(() => { now.value = new Date() }, 60_000)
onBeforeUnmount(() => clearInterval(timer))

const timed = computed(() => (data.value?.evs ?? []).filter((e) => !e.allDay))
const allDay = computed(() => (data.value?.evs ?? []).filter((e) => e.allDay))
const count = computed(() => data.value ? n('%n event', '%n events', data.value.evs.length) : '')
</script>

<template>
	<WidgetHead :count="count" :more="{ label: t('Calendar'), href: generateUrl('/apps/calendar/') }">
		<CalendarFilter
			v-if="data?.cals.length"
			:calendars="data.cals"
			:hidden="hiddenCalendars"
			@change="setHiddenCalendars" />
	</WidgetHead>
	<WidgetBody :loading="loading" :error="error" @retry="reload">
		<p v-if="allDay.length" class="nxe-allday">
			<span>{{ t('all day') }}</span>
			<a v-for="e in allDay" :key="e.id" :href="eventHref(e)">{{ e.title }}</a>
		</p>
		<Ribbon :events="timed" :now="now" :href="eventHref" />
	</WidgetBody>
</template>
