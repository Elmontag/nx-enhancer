<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import { Lock } from 'lucide-vue-next'
import { t } from '@/shared/l10n'

/** One setting with a few named values: label, explanation, where the value comes from, lock or way back. */
defineProps<{
	name: string
	modelValue: string
	label: string
	description?: string
	options: Record<string, string>
	error?: string
	disabled?: boolean
	lockable?: boolean
	locked?: boolean
	/** personal settings: "default", "own" or "locked" */
	origin?: 'default' | 'own' | 'locked'
}>()
const emit = defineEmits<{ (e: 'update:modelValue', v: string): void, (e: 'update:locked', v: boolean): void, (e: 'reset'): void }>()
</script>

<template>
	<div class="nxe-setting nxe-choice" :class="{ 'has-error': error }">
		<div class="nxe-choice__text">
			<label :for="'nxe-' + name" class="nxe-setting__label">{{ label }}</label>
			<p v-if="description" :id="'nxe-' + name + '-d'" class="nxe-setting__desc">
				{{ description }}
			</p>
		</div>
		<div class="nxe-choice__value">
			<select
				:id="'nxe-' + name"
				class="nxe-select"
				:value="modelValue"
				:disabled="disabled"
				:aria-describedby="description ? 'nxe-' + name + '-d' : undefined"
				@change="emit('update:modelValue', ($event.target as HTMLSelectElement).value)">
				<option v-for="(text, key) in options" :key="key" :value="key">
					{{ text }}
				</option>
			</select>
			<label v-if="lockable" class="nxe-lock" :title="t('Users cannot change this')">
				<input type="checkbox" :checked="locked" @change="emit('update:locked', ($event.target as HTMLInputElement).checked)">
				<Lock :size="14" aria-hidden="true" />
				<span>{{ t('Lock for users') }}</span>
			</label>
			<p v-else-if="origin" class="nxe-setting__desc">
				<template v-if="origin === 'locked'">
					<Lock :size="14" aria-hidden="true" /> {{ t('Set by your administration') }}
				</template>
				<template v-else-if="origin === 'own'">
					{{ t('Your choice') }} ·
					<button
						type="button"
						class="nxe-linkbtn"
						:disabled="disabled"
						@click="emit('reset')">
						{{ t('Use the default') }}
					</button>
				</template>
				<template v-else>
					{{ t('Default of your administration') }}
				</template>
			</p>
		</div>
		<p v-if="error" class="nxe-setting__error" role="alert">
			{{ error }}
		</p>
	</div>
</template>
