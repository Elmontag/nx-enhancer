<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import { X } from 'lucide-vue-next'
import { computed, ref, useId } from 'vue'
import { t } from '@/shared/l10n'

export interface Option { id: string, name: string }

/** Multi-select with search: chosen items as chips, matching items as a checkbox list. */
const props = defineProps<{ modelValue: string[], options: Option[], label: string, placeholder?: string, emptyText?: string }>()
const emit = defineEmits<{ (e: 'update:modelValue', v: string[]): void }>()
const id = useId()
const query = ref('')
const open = ref(false)

const names = computed(() => new Map(props.options.map((o) => [o.id, o.name])))
const matches = computed(() => {
	const q = query.value.trim().toLowerCase()
	return props.options.filter((o) => !q || o.name.toLowerCase().includes(q) || o.id.toLowerCase().includes(q)).slice(0, 50)
})
/**
 *
 * @param o
 * @param on
 */
function toggle(o: Option, on: boolean) {
	emit('update:modelValue', on ? [...props.modelValue, o.id] : props.modelValue.filter((x) => x !== o.id))
}
</script>

<template>
	<div class="nxe-chips" @focusout="(e) => { if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) open = false }">
		<label :for="id" class="nxe-chips__label">{{ label }}</label>
		<ul v-if="modelValue.length" class="nxe-chips__chosen" :aria-label="t('Chosen')">
			<li v-for="v in modelValue" :key="v" class="nxe-chip">
				<span>{{ names.get(v) ?? v }}</span>
				<button type="button" :aria-label="t('Remove {name}', { name: names.get(v) ?? v })" @click="emit('update:modelValue', modelValue.filter((x) => x !== v))">
					<X :size="14" aria-hidden="true" />
				</button>
			</li>
		</ul>
		<p v-else-if="emptyText" class="nxe-chips__empty">
			{{ emptyText }}
		</p>
		<input
			:id="id"
			v-model="query"
			class="nxe-select"
			type="search"
			autocomplete="off"
			:placeholder="placeholder ?? t('Search …')"
			:aria-expanded="open"
			:aria-controls="id + '-list'"
			@focus="open = true"
			@keydown.esc="open = false">
		<ul v-show="open" :id="id + '-list'" class="nxe-chips__list">
			<li v-for="o in matches" :key="o.id">
				<label>
					<input type="checkbox" :checked="modelValue.includes(o.id)" @change="toggle(o, ($event.target as HTMLInputElement).checked)">
					<span>{{ o.name }}</span>
					<small v-if="o.name !== o.id">{{ o.id }}</small>
				</label>
			</li>
			<li v-if="!matches.length" class="nxe-chips__none">
				{{ t('No matches') }}
			</li>
		</ul>
	</div>
</template>
