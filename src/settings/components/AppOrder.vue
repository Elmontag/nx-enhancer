<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import { t } from '@/shared/l10n'
import { cssUrl } from '@/shared/url'

export interface AppInfo { id: string, name: string, icon: string }

/** An ordered list of apps: add, move, remove. Works with keyboard and touch alike. */
const props = defineProps<{ modelValue: string[], apps: AppInfo[], max: number, label: string }>()
const emit = defineEmits<{ (e: 'update:modelValue', v: string[]): void }>()

const byId = computed(() => new Map(props.apps.map((a) => [a.id, a])))
const chosen = computed(() => props.modelValue.map((id) => byId.value.get(id) ?? { id, name: id, icon: '' }))
const available = computed(() => props.apps.filter((a) => !props.modelValue.includes(a.id)))
const pick = ref('')
const live = ref('')

/**
 *
 * @param i
 * @param d
 */
function move(i: number, d: number) {
	const list = [...props.modelValue]
	const j = i + d
	if (j < 0 || j >= list.length) {
		return
	}
	[list[i], list[j]] = [list[j]!, list[i]!]
	emit('update:modelValue', list)
	live.value = t('{app} moved to position {pos}', { app: chosen.value[i]!.name, pos: j + 1 })
}
/**
 *
 * @param i
 */
function remove(i: number) {
	live.value = t('{app} removed', { app: chosen.value[i]!.name })
	emit('update:modelValue', props.modelValue.filter((_, k) => k !== i))
}
/**
 *
 */
function add() {
	if (pick.value && props.modelValue.length < props.max) {
		emit('update:modelValue', [...props.modelValue, pick.value])
		live.value = t('{app} added', { app: byId.value.get(pick.value)?.name ?? pick.value })
		pick.value = ''
	}
}
const icon = (a: AppInfo) => (cssUrl(a.icon) ? { '--nxe-icon': cssUrl(a.icon)! } : {})
</script>

<template>
	<div class="nxe-apporder">
		<ol class="nxe-apporder__list" :aria-label="label">
			<li v-for="(a, i) in chosen" :key="a.id">
				<span class="nxe-apporder__icon" :style="icon(a)" aria-hidden="true" />
				<span class="nxe-apporder__name">{{ a.name }}</span>
				<NcButton
					variant="tertiary"
					size="small"
					:disabled="i === 0"
					:aria-label="t('Move {app} up', { app: a.name })"
					@click="move(i, -1)">
					<template #icon>
						<ArrowUp :size="16" />
					</template>
				</NcButton>
				<NcButton
					variant="tertiary"
					size="small"
					:disabled="i === chosen.length - 1"
					:aria-label="t('Move {app} down', { app: a.name })"
					@click="move(i, 1)">
					<template #icon>
						<ArrowDown :size="16" />
					</template>
				</NcButton>
				<NcButton
					variant="tertiary"
					size="small"
					:aria-label="t('Remove {app}', { app: a.name })"
					@click="remove(i)">
					<template #icon>
						<X :size="16" />
					</template>
				</NcButton>
			</li>
			<li v-if="!chosen.length" class="nxe-apporder__empty">
				{{ t('No apps chosen: the first apps of the navigation are used.') }}
			</li>
		</ol>
		<div class="nxe-apporder__add">
			<label class="hidden-visually" for="nxe-apporder-pick">{{ t('Add app') }}</label>
			<select
				id="nxe-apporder-pick"
				v-model="pick"
				class="nxe-select"
				:disabled="modelValue.length >= max || !available.length">
				<option value="">
					{{ modelValue.length >= max ? t('Maximum reached') : t('Add app …') }}
				</option>
				<option v-for="a in available" :key="a.id" :value="a.id">
					{{ a.name }}
				</option>
			</select>
			<NcButton :disabled="!pick" @click="add">
				<template #icon>
					<Plus :size="16" />
				</template>
				{{ t('Add') }}
			</NcButton>
		</div>
		<p class="hidden-visually" aria-live="polite">
			{{ live }}
		</p>
	</div>
</template>
