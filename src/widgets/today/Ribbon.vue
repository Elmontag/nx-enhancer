<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { CalEvent } from '../common/caldav'

import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { hm, spanText } from '../common/days'
import { baseHeight, EVENING, LANE, TRACK } from './fill'
import { ribbon } from './ribbon'
import { t } from '@/shared/l10n'

/**
 * The day as a bar from 8 to 22 (longer when something of today is earlier or later) with a line at
 * the current time. Where the card is narrow the bar keeps its width and scrolls sideways,
 * starting a little before now.
 */
const props = defineProps<{ events: CalEvent[], now: Date, href: (e: CalEvent) => string, lane?: number, height?: number, tall?: boolean, head?: boolean }>()
/** Space on each side of an event: back-to-back events stay two boxes, not one. */
const GAP = 1
// in the header the day ends with the last event, or a little after now
const view = computed(() => props.head ? ribbon(props.events, props.now, Math.max(EVENING, Math.min(22, props.now.getHours() + 1))) : ribbon(props.events, props.now))
const top = computed(() => props.head ? TRACK : 30)
/**
 * An hour whose label would lie under that of the current time.
 *
 * @param at place of the hour in percent
 */
const hidden = (at: number) => !!props.head && view.value.now !== null && Math.abs(at - view.value.now) < 6
const lane = computed(() => props.lane ?? LANE)
const height = computed(() => props.height ?? baseHeight(view.value.lanes))
/**
 * Time and place under the title, where the lanes have room for them.
 *
 * @param e the event
 */
const meta = (e: CalEvent) => [spanText(e, props.now).replace(' – ', '–'), e.location].filter(Boolean).join(' · ')

/**
 * Time, title and, in words, that the event is running: not everyone sees the mark.
 *
 * @param b its box
 * @param b.e the event
 * @param b.running whether it is running
 */
const label = (b: { e: CalEvent, running: boolean }) => [spanText(b.e, props.now) + ' ' + b.e.title, b.running && t('running now')].filter(Boolean).join(', ')

const box = ref<HTMLElement | null>(null)
/** Brings the current time into view, with an hour of the past before it. */
function toNow() {
	const el = box.value
	if (el && view.value.now !== null && el.scrollWidth > el.clientWidth) {
		const left = (view.value.now / 100) * el.scrollWidth - el.clientWidth * 0.2
		// the bar runs from left to right in every language; read from the right, scrolling starts at its end
		el.scrollLeft = getComputedStyle(el).direction === 'rtl' ? left - (el.scrollWidth - el.clientWidth) : left
	}
}
onMounted(() => nextTick(toNow))
// the card may get its final width only after the first paint
watch(() => props.events, () => nextTick(toNow))
</script>

<template>
	<div
		ref="box"
		class="nxe-rb"
		role="group"
		:aria-label="events.length ? t('Timeline of today') : t('Timeline of today: no events')"
		tabindex="0">
		<div class="nxe-rb__in" :style="{ height: height + 'px', '--nxe-rb-span': Math.max(1, view.span / 10) }">
			<span
				v-for="tk in view.ticks"
				:key="tk.h"
				class="nxe-rb__g"
				aria-hidden="true"
				:style="{ left: tk.at + '%' }"><small v-if="(head || tk.at < 99) && !hidden(tk.at)">{{ tk.h }}</small></span>
			<a
				v-for="b in view.boxes"
				:key="b.e.id"
				class="nxe-rb__ev"
				:class="{ 'is-past': b.past, 'is-now': b.running, 'is-tall': tall, 'is-before': b.before, 'is-after': b.after }"
				:href="href(b.e)"
				:title="label(b)"
				:aria-label="label(b)"
				:style="{ left: `calc(${b.left}% + ${GAP}px)`, width: `calc(${b.width}% - ${2 * GAP}px)`, top: top + b.lane * lane + 'px', height: lane - 6 + 'px', '--nxe-done': b.running ? b.done + '%' : undefined }"><span>{{ b.e.title }}</span><small v-if="tall" class="nxe-rb__meta">{{ meta(b.e) }}</small></a>
			<span
				v-if="view.now !== null"
				class="nxe-rb__now"
				aria-hidden="true"
				:style="{ left: view.now + '%' }"><small v-if="head">{{ hm(now) }}</small></span>
			<span v-if="head" class="nxe-rb__track" aria-hidden="true"><i :style="{ width: (view.now ?? (now.getHours() < 12 ? 0 : 100)) + '%' }" /></span>
		</div>
	</div>
</template>
