<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { Component } from 'vue'

import { nextTick, onBeforeUnmount, ref } from 'vue'

export interface HeroItem { key: string, label: string, icon: Component, href?: string, checked?: boolean, disabled?: boolean }

/** Button of the header with a menu below it; keyboard as in every menu (arrows, Home, End, Escape). */
defineProps<{ label: string, items: HeroItem[], square?: boolean }>()
const emit = defineEmits<{ (e: 'pick', key: string): void, (e: 'open'): void }>()

const root = ref<HTMLElement | null>(null)
const button = ref<HTMLButtonElement | null>(null)
const shown = ref(false)
const entries = () => [...(root.value?.querySelectorAll<HTMLElement>('[role^="menuitem"]:not([disabled])') ?? [])]

/**
 * Closes the menu when something outside is used.
 *
 * @param e pointer event
 */
function outside(e: PointerEvent) {
	if (!root.value?.contains(e.target as Node)) {
		close(false)
	}
}
/** Opens the menu and puts the focus on its first entry. */
async function open() {
	shown.value = true
	emit('open')
	document.addEventListener('pointerdown', outside, true)
	await nextTick()
	entries()[0]?.focus()
}
/**
 * Closes the menu.
 *
 * @param refocus put the focus back on the button
 */
function close(refocus: boolean) {
	shown.value = false
	document.removeEventListener('pointerdown', outside, true)
	if (refocus) {
		button.value?.focus()
	}
}
/**
 * Keyboard inside the menu.
 *
 * @param e key event
 */
function key(e: KeyboardEvent) {
	if (e.key === 'Escape') {
		e.stopPropagation()
		close(true)
	} else if (e.key === 'Tab') {
		close(false)
	} else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
		e.preventDefault()
		const list = entries()
		const i = list.indexOf(document.activeElement as HTMLElement)
		const to = e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : (i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length
		list[to]?.focus()
	}
}
/**
 * Runs an entry.
 *
 * @param item the entry
 */
function pick(item: HeroItem) {
	close(!item.href)
	emit('pick', item.key)
}
onBeforeUnmount(() => document.removeEventListener('pointerdown', outside, true))
</script>

<template>
	<div ref="root" class="nxe-hmenu">
		<button
			ref="button"
			type="button"
			class="nxe-chip"
			:class="{ 'nxe-chip--sq': square }"
			aria-haspopup="menu"
			:aria-expanded="shown"
			:aria-label="label"
			:title="square ? label : undefined"
			@click="shown ? close(true) : open()"
			@keydown.down.prevent="open">
			<slot />
		</button>
		<div
			v-if="shown"
			class="nxe-hmenu__box"
			role="menu"
			:aria-label="label"
			@keydown="key">
			<component
				:is="item.href ? 'a' : 'button'"
				v-for="item in items"
				:key="item.key"
				:type="item.href ? undefined : 'button'"
				:href="item.href"
				class="nxe-hmenu__item"
				:role="item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'"
				:aria-checked="item.checked"
				:disabled="item.disabled || undefined"
				tabindex="-1"
				@click="pick(item)">
				<component :is="item.icon" :size="18" aria-hidden="true" />
				<span>{{ item.label }}</span>
			</component>
		</div>
	</div>
</template>
