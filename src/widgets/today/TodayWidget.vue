<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { Calendar, CalEvent } from '../common/caldav'

import { generateUrl } from '@nextcloud/router'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import WidgetBody from '../common/WidgetBody.vue'
import WidgetHead from '../common/WidgetHead.vue'
import CalendarFilter from './CalendarFilter.vue'
import Ribbon from './Ribbon.vue'
import { calendars, events } from '../common/caldav'
import { day0, dayText, eventHref, hm } from '../common/days'
import { hiddenCalendars, isShown, setHiddenCalendars } from '../common/hiddenCalendars'
import { forgetAll } from '../common/sources'
import { useLoader } from '../common/useLoader'
import { agenda, minutesUntil, takesDay } from './agenda'
import { baseHeight, fill, headFill } from './fill'
import { ribbon } from './ribbon'
import { n, t } from '@/shared/l10n'

/**
 * Today as one timeline. Next to a taller card the bar grows until time and place fit, and
 * what is left shows the next events and tomorrow's; alone the card stays as low as its bar.
 * Tomorrow is loaded with today for that. Tasks have a widget of their own.
 */
const { data, loading, error, reload } = useLoader<{ evs: CalEvent[], cals: Calendar[] }>(async () => {
	const now = new Date()
	const [cals, evs] = await Promise.all([calendars(), events(day0(now), day0(now, 2), isShown)])
	return { evs, cals }
}, 5 * 60 * 1000, 'today')
watch(hiddenCalendars, () => reload())

/** An event just captured shows at once. */
function captured() {
	forgetAll()
	reload()
}
window.addEventListener('nxe:event', captured)
onBeforeUnmount(() => window.removeEventListener('nxe:event', captured))

const now = ref(new Date())
const timer = setInterval(() => { now.value = new Date() }, 60_000)
onBeforeUnmount(() => clearInterval(timer))

const day = computed(() => agenda(data.value?.evs ?? [], now.value))
const timed = computed(() => day.value.today.filter((e) => !takesDay(e, now.value)))
const allDay = computed(() => day.value.today.filter((e) => takesDay(e, now.value)))
const count = computed(() => data.value ? n('%n event', '%n events', day.value.today.length) : '')

// the stage takes what the card has to spare; it has no height of its own (contain: size),
// so the card is never held up by what it shows there
const stage = ref<HTMLElement | null>(null)
const space = ref(0)
/** Whether the widget stands in the header of the start page; moving it there changes its width. */
const head = ref(false)
const watcher = new ResizeObserver(([entry]) => {
	head.value = !!stage.value?.closest('.nxe-hero')
	space.value = Math.floor(entry?.contentRect.height ?? 0)
})
onMounted(() => watch(stage, (el, old) => {
	if (old) {
		watcher.unobserve(old)
	}
	if (el) {
		head.value = !!el.closest('.nxe-hero')
		watcher.observe(el)
	}
}, { immediate: true }))
onBeforeUnmount(() => watcher.disconnect())
const lanes = computed(() => ribbon(timed.value, now.value).lanes)
const plan = computed(() => head.value ? headFill(lanes.value, !timed.value.length) : fill(space.value, lanes.value, { next: day.value.next.length, tomorrow: day.value.tomorrow.length }))
const lists = computed(() => [
	{ key: 'next', head: t('Coming next'), items: day.value.next.slice(0, plan.value.next).map((e) => ({ e, at: hm(e.start), meta: [soon(e), e.location].filter(Boolean).join(' · ') })) },
	{ key: 'tomorrow', head: t('Tomorrow'), items: day.value.tomorrow.slice(0, plan.value.tomorrow).map((e) => ({ e, at: e.allDay ? t('all day') : hm(e.start), meta: e.location })) },
].filter((l) => l.items.length > 0))
/**
 * "until Friday" for what goes on after today.
 *
 * @param e an event of the all-day line
 */
function lasts(e: CalEvent): string {
	// all-day events end at midnight after their last day
	const last = new Date(+e.end - 1)
	return last >= day0(now.value, 1) ? t('until {date}', { date: dayText(last, now.value) }) : ''
}
/**
 * "in 40 min" for what begins within the hour.
 *
 * @param e the event
 */
function soon(e: CalEvent): string {
	const m = minutesUntil(e, now.value)
	return m === null ? '' : n('in %n minute', 'in %n minutes', m)
}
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
			<a v-for="e in allDay" :key="e.id" :href="eventHref(e)">{{ e.title }}<small v-if="lasts(e)">{{ lasts(e) }}</small></a>
		</p>
		<div ref="stage" class="nxe-today" :style="{ minHeight: (head ? plan.ribbon : baseHeight(lanes)) + 'px' }">
			<Ribbon
				:events="timed"
				:now="now"
				:href="eventHref"
				:lane="plan.lane"
				:height="plan.ribbon"
				:tall="plan.tall"
				:head="head" />
			<section v-for="l in lists" :key="l.key" class="nxe-today__list">
				<h3>{{ l.head }}</h3>
				<a
					v-for="it in l.items"
					:key="it.e.id"
					class="nxe-today__row"
					:href="eventHref(it.e)">
					<span class="nxe-today__at">{{ it.at }}</span>
					<span class="nxe-today__t">{{ it.e.title }}</span>
					<span v-if="it.meta" class="nxe-today__m">{{ it.meta }}</span>
				</a>
			</section>
		</div>
	</WidgetBody>
</template>
