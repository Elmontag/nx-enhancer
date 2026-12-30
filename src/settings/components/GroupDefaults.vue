<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { AppInfo } from './AppOrder.vue'
import type { Option } from './ChipPicker.vue'

import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import AppOrder from './AppOrder.vue'
import { t } from '@/shared/l10n'

export interface GroupDefault { group: string, apps: string[] }

/** Starting apps per group, e.g. "Family" gets Photos and Calendar, "Office" gets Files and Talk. */
const props = defineProps<{ modelValue: GroupDefault[], groups: Option[], apps: AppInfo[], max: number, error?: string }>()
const emit = defineEmits<{ (e: 'update:modelValue', v: GroupDefault[]): void }>()
const pick = ref('')
const free = computed(() => props.groups.filter((g) => !props.modelValue.some((x) => x.group === g.id)))
const name = (id: string) => props.groups.find((g) => g.id === id)?.name ?? id

/**
 *
 */
function add() {
	if (pick.value) {
		emit('update:modelValue', [...props.modelValue, { group: pick.value, apps: [] }])
		pick.value = ''
	}
}
/**
 *
 * @param i
 * @param apps
 */
function setApps(i: number, apps: string[]) {
	emit('update:modelValue', props.modelValue.map((x, k) => (k === i ? { ...x, apps } : x)))
}
/**
 *
 * @param i
 * @param d
 */
function move(i: number, d: number) {
	const list = [...props.modelValue]
	const j = i + d
	if (j < 0 || j >= list.length) { return }
	[list[i], list[j]] = [list[j]!, list[i]!]
	emit('update:modelValue', list)
}
</script>

<template>
	<div class="nxe-records">
		<p class="nxe-setting__desc nxe-records__empty">
			{{ t('Only a starting point, all other apps stay within reach. To block an app, use “Limit to groups” under Apps in Nextcloud.') }}
		</p>
		<p class="nxe-setting__desc nxe-records__empty">
			{{ t('Someone in several groups gets the first matching one. Everybody else gets the general starting set above.') }}
		</p>
		<div v-for="(g, i) in modelValue" :key="g.group" class="nxe-groupdef">
			<div class="nxe-groupdef__head">
				<b>{{ name(g.group) }}</b>
				<span class="nxe-grow" />
				<NcButton
					variant="tertiary"
					:disabled="i === 0"
					:aria-label="t('Move {name} up', { name: name(g.group) })"
					@click="move(i, -1)">
					<template #icon>
						<ArrowUp :size="16" />
					</template>
				</NcButton>
				<NcButton
					variant="tertiary"
					:disabled="i === modelValue.length - 1"
					:aria-label="t('Move {name} down', { name: name(g.group) })"
					@click="move(i, 1)">
					<template #icon>
						<ArrowDown :size="16" />
					</template>
				</NcButton>
				<NcButton variant="tertiary" :aria-label="t('Delete {name}', { name: name(g.group) })" @click="emit('update:modelValue', modelValue.filter((_, k) => k !== i))">
					<template #icon>
						<Trash2 :size="16" />
					</template>
				</NcButton>
			</div>
			<AppOrder
				:modelValue="g.apps"
				:apps="apps"
				:max="max"
				:label="t('Starting apps for {name}', { name: name(g.group) })"
				@update:modelValue="setApps(i, $event)" />
		</div>
		<div class="nxe-apporder__add">
			<label class="hidden-visually" for="nxe-gd-pick">{{ t('Group') }}</label>
			<select
				id="nxe-gd-pick"
				v-model="pick"
				class="nxe-select"
				:disabled="!free.length">
				<option value="">
					{{ t('Add a group …') }}
				</option>
				<option v-for="g in free" :key="g.id" :value="g.id">
					{{ g.name }}
				</option>
			</select>
			<NcButton :disabled="!pick" @click="add">
				<template #icon>
					<Plus :size="16" />
				</template>
				{{ t('Add') }}
			</NcButton>
		</div>
		<p v-if="error" class="nxe-setting__error" role="alert">
			{{ error }}
		</p>
	</div>
</template>
