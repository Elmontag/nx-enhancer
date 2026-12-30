<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import { RotateCcw } from 'lucide-vue-next'
import { computed } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import { n, t } from '@/shared/l10n'

/**
 * CSS with size, discard and save (also Ctrl+S); the server checks it and says what it refuses.
 * Folded, the CSS opens on demand. The slot stands between the CSS and the buttons.
 */
const props = defineProps<{ id: string, modelValue: string, dirty: boolean, error?: string, saveLabel: string, folded?: boolean }>()
const emit = defineEmits<{ (e: 'update:modelValue', v: string): void, (e: 'save'): void, (e: 'discard'): void }>()
const MAX = 2 * 1024 * 1024
const size = computed(() => new TextEncoder().encode(props.modelValue).length)

/** Saves when there is something to save. */
function save() {
	if (props.dirty && size.value <= MAX) {
		emit('save')
	}
}
</script>

<template>
	<div class="nxe-css">
		<component :is="folded ? 'details' : 'div'" :class="{ 'nxe-fold': folded }">
			<summary v-if="folded">
				{{ t('Show the CSS') }}
			</summary>
			<textarea
				:id="id"
				class="nxe-code"
				rows="12"
				spellcheck="false"
				autocapitalize="off"
				placeholder=":root { --theme-radius: 12px; }"
				:aria-label="t('CSS')"
				:value="modelValue"
				:aria-invalid="!!error"
				@input="emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)"
				@keydown.ctrl.s.prevent="save"
				@keydown.meta.s.prevent="save" />
		</component>
		<slot />
		<div class="nxe-code__bar">
			<span v-if="!folded || size > MAX" :class="{ 'nxe-setting__error': size > MAX }">{{ n('%n byte', '%n bytes', size) }} / 2 MiB</span>
			<span class="nxe-grow" />
			<NcButton variant="tertiary" :disabled="!dirty" @click="emit('discard')">
				<template #icon>
					<RotateCcw :size="16" />
				</template>
				{{ t('Discard changes') }}
			</NcButton>
			<NcButton variant="primary" :disabled="!dirty || size > MAX" @click="save">
				{{ saveLabel }}
			</NcButton>
		</div>
		<p v-if="error" class="nxe-setting__error" role="alert">
			{{ error }}
		</p>
		<p v-if="!folded" class="nxe-setting__desc nxe-setting__desc--flush">
			{{ t('No scripts, no external addresses, no @import.') }}
		</p>
	</div>
</template>
