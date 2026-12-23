<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { RailApp } from '../../state'
import type { Shortcut } from '@/shared/types'

import { LayoutGrid } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AppIcon from '../../components/AppIcon.vue'
import ShortcutIcon from '../shortcuts/ShortcutIcon.vue'

/**
 * The lens over the rail: a second row of the same icons, enlarged by the design (lens.ts), seen through
 * a round window that rests on one item. Only its centre is set here, everything else is up to CSS;
 * the lens glides because --nxe-y is a registered property (styles/_rail.scss).
 */
export interface LensItem { key: string, app?: RailApp, sc?: Shortcut, count?: number, dot?: boolean }
const props = defineProps<{ items: LensItem[], target: string, lineIcons: boolean, rail: HTMLElement | null }>()

const places = ref<Record<string, number>>({})
const x = ref(0)
const size = ref(44)
// moves without gliding: at the start, and when the rail itself has moved
const still = ref(true)
const view = ref({ top: 0, bottom: 0 })
const y = computed(() => places.value[props.target])
// an app that is scrolled out of the rail has no lens
const shown = computed(() => y.value !== undefined && (props.target === 'all' || (y.value > view.value.top && y.value < view.value.bottom)))

let frame = 0
/** Reads where the icons are. */
function measure() {
	const rail = props.rail
	const list = rail?.querySelector('.nxe-rail__list')
	if (!rail || !list) {
		return
	}
	still.value = true
	const found: Record<string, number> = {}
	for (const el of rail.querySelectorAll<HTMLElement>('.nxe-rail__item[data-focus]')) {
		const r = el.getBoundingClientRect()
		found[el.dataset.focus!] = r.top + r.height / 2
		x.value = r.left + r.width / 2
		size.value = r.height
	}
	const box = list.getBoundingClientRect()
	view.value = { top: box.top, bottom: box.bottom }
	places.value = found
	// two frames: the new place must be painted once before the next move may glide
	cancelAnimationFrame(frame)
	frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => { still.value = false }) })
}

const sizer = new ResizeObserver(measure)
onMounted(() => {
	const list = props.rail?.querySelector('.nxe-rail__list')
	if (props.rail && list) {
		sizer.observe(props.rail)
		sizer.observe(list)
		list.addEventListener('scroll', measure, { passive: true })
	}
	window.addEventListener('resize', measure)
	measure()
})
onBeforeUnmount(() => {
	sizer.disconnect()
	cancelAnimationFrame(frame)
	window.removeEventListener('resize', measure)
	props.rail?.querySelector('.nxe-rail__list')?.removeEventListener('scroll', measure)
})
watch(() => props.items.map((i) => i.key).join(), () => nextTick(measure))
</script>

<template>
	<div
		v-if="shown"
		class="nxe-lens"
		:class="{ 'is-still': still }"
		:style="{ '--nxe-x': x + 'px', '--nxe-y': y + 'px', '--nxe-size': size + 'px' }"
		aria-hidden="true">
		<div class="nxe-lens__in" :style="{ '--nxe-y': y + 'px' }">
			<span
				v-for="item in items"
				:key="item.key"
				class="nxe-lens__i"
				:style="{ left: x + 'px', top: (places[item.key] ?? -999) + 'px' }">
				<AppIcon v-if="item.app" :app="item.app" :line="lineIcons" />
				<ShortcutIcon v-else-if="item.sc" :shortcut="item.sc" :strokeWidth="1.6" />
				<LayoutGrid
					v-else
					class="nxe-icon"
					:size="20"
					:stroke-width="1.6" />
				<span v-if="item.count" class="nxe-badge">{{ Math.min(item.count, 99) }}</span>
				<span v-else-if="item.dot" class="nxe-dot" />
			</span>
		</div>
	</div>
</template>
