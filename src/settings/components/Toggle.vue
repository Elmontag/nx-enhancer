<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import { Lock } from 'lucide-vue-next'
import NcCheckboxRadioSwitch from '@nextcloud/vue/components/NcCheckboxRadioSwitch'
import { t } from '@/shared/l10n'

/** One switch with label, explanation, error and optional lock state. */
defineProps<{ modelValue: boolean, label: string, description?: string, error?: string, disabled?: boolean, locked?: boolean, lockable?: boolean }>()
const emit = defineEmits<{ (e: 'update:modelValue', v: boolean): void, (e: 'update:locked', v: boolean): void }>()
</script>

<template>
	<div class="nxe-setting" :class="{ 'has-error': error }">
		<div class="nxe-setting__row">
			<NcCheckboxRadioSwitch
				type="switch"
				:modelValue="modelValue"
				:disabled="disabled"
				@update:modelValue="emit('update:modelValue', $event)">
				{{ label }}
			</NcCheckboxRadioSwitch>
			<label v-if="lockable" class="nxe-lock" :title="t('Users cannot change this')">
				<input type="checkbox" :checked="locked" @change="emit('update:locked', ($event.target as HTMLInputElement).checked)">
				<Lock :size="14" aria-hidden="true" />
				<span>{{ t('Lock for users') }}</span>
			</label>
		</div>
		<p v-if="description" class="nxe-setting__desc">
			{{ description }}
		</p>
		<p v-if="error" class="nxe-setting__error" role="alert">
			{{ error }}
		</p>
	</div>
</template>
