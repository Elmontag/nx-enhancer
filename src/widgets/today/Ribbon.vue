<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { CalEvent } from '../common/caldav'

import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { hm } from '../common/days'
import { ribbon } from './ribbon'
import { t } from '@/shared/l10n'

/**
 * The day as a bar from 8 to 22 (longer when something is earlier or later) with a line at
 * the current time. Where the card is narrow the bar keeps its width and scrolls sideways,
 * starting a little before now.
 */
const props = defineProps<{ events: CalEvent[], now: Date, href: (e: CalEvent) => string }>()
const LANE = 40
const view = computed(() => ribbon(props.events, props.now))
const height = computed(() => Math.max(112, 34 + view.value.lanes * LANE))

const box = ref<HTMLElement | null>(null)
/** Brings the current time into view, with an hour of the past before it. */
function toNow() {
	const el = box.value
	if (el && view.value.now !== null && el.scrollWidth > el.clientWidth) {
		el.scrollLeft = (view.value.now / 100) * el.scrollWidth - el.clientWidth * 0.2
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
		<div class="nxe-rb__in" :style="{ height: height + 'px' }">
			<span
				v-for="tk in view.ticks"
				:key="tk.h"
				class="nxe-rb__g"
				aria-hidden="true"
				:style="{ left: tk.at + '%' }"><small v-if="tk.at < 99">{{ tk.h }}</small></span>
			<a
				v-for="b in view.boxes"
				:key="b.e.id"
				class="nxe-rb__ev"
				:class="{ 'is-past': b.past }"
				:href="href(b.e)"
				:title="hm(b.e.start) + ' – ' + hm(b.e.end) + ' ' + b.e.title"
				:aria-label="hm(b.e.start) + ' – ' + hm(b.e.end) + ' ' + b.e.title"
				:style="{ left: b.left + '%', width: b.width + '%', top: 30 + b.lane * LANE + 'px' }"><span>{{ b.e.title }}</span></a>
			<span
				v-if="view.now !== null"
				class="nxe-rb__now"
				aria-hidden="true"
				:style="{ left: view.now + '%' }" />
		</div>
	</div>
</template>
