<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { Component } from 'vue'

import { onBeforeUnmount, onMounted, ref } from 'vue'

export interface MenuItem {
	label: string
	icon?: Component
	disabled?: boolean
	/** keep the focus on the item the menu belongs to afterwards */
	refocus?: boolean
	run?: () => unknown
}

/** Small context menu beside the rail: keyboard (arrows, Escape) and pointer. */
const props = defineProps<{ label: string, x: number, y: number, items: MenuItem[] }>()
const emit = defineEmits<{ (e: 'done', refocus: boolean): void }>()
const el = ref<HTMLElement | null>(null)

/**
 *
 * @param item
 */
function act(item: MenuItem) {
	item.run?.()
	emit('done', item.refocus !== false)
}
/**
 *
 * @param e
 */
function outside(e: PointerEvent) {
	if (el.value && !el.value.contains(e.target as Node)) {
		emit('done', false)
	}
}
/**
 *
 * @param e
 */
function key(e: KeyboardEvent) {
	if (e.key === 'Escape') {
		e.stopPropagation()
		emit('done', true)
		return
	}
	const items = [...(el.value?.querySelectorAll<HTMLElement>('button:not([disabled])') ?? [])]
	const i = items.indexOf(document.activeElement as HTMLElement)
	if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
		e.preventDefault()
		items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
	}
}
onMounted(() => {
	document.addEventListener('pointerdown', outside, true)
	el.value?.querySelector<HTMLElement>('button:not([disabled])')?.focus()
	// keep inside the viewport
	const r = el.value?.getBoundingClientRect()
	if (r && el.value) {
		el.value.style.left = Math.max(8, Math.min(props.x, innerWidth - r.width - 8)) + 'px'
		el.value.style.top = Math.max(8, Math.min(props.y, innerHeight - r.height - 8)) + 'px'
	}
})
onBeforeUnmount(() => document.removeEventListener('pointerdown', outside, true))
</script>

<template>
	<div
		ref="el"
		class="nxe-menu"
		role="menu"
		:aria-label="label"
		:style="{ left: x + 'px', top: y + 'px' }"
		@keydown="key">
		<template v-for="(item, i) in items" :key="i">
			<button
				v-if="item.run"
				type="button"
				role="menuitem"
				:disabled="item.disabled"
				@click="act(item)">
				<component
					:is="item.icon"
					v-if="item.icon"
					:size="16"
					aria-hidden="true" /> {{ item.label }}
			</button>
			<p v-else class="nxe-menu__note" role="presentation">
				{{ item.label }}
			</p>
		</template>
	</div>
</template>
