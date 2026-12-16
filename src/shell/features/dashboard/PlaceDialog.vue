<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import { X } from 'lucide-vue-next'
import { ref } from 'vue'
import { setWeatherPlace, weatherPlace } from './facts'
import { t } from '@/shared/l10n'

/** Place for the weather in the header; it is stored by Nextcloud's weather status. */
const emit = defineEmits<{ (e: 'saved'): void }>()
const dlg = ref<HTMLDialogElement | null>(null)
const place = ref('')
const busy = ref(false)
const error = ref('')

/** Opens the dialog with the place set so far. */
function open() {
	error.value = ''
	dlg.value?.showModal()
	weatherPlace().then((p) => { place.value ||= p }).catch(() => undefined)
}
/** Saves the place; stays open when the server does not find it. */
async function save() {
	if (!place.value.trim() || busy.value) {
		return
	}
	busy.value = true
	error.value = ''
	try {
		if (await setWeatherPlace(place.value.trim())) {
			dlg.value?.close()
			emit('saved')
		} else {
			error.value = t('This place was not found.')
		}
	} catch {
		error.value = t('This place was not found.')
	} finally {
		busy.value = false
	}
}
defineExpose({ open })
</script>

<template>
	<dialog
		ref="dlg"
		class="nxe-sizes"
		:aria-label="t('Place for the weather')"
		@click.self="dlg?.close()">
		<header class="nxe-sizes__head">
			<h2>{{ t('Place for the weather') }}</h2>
			<button
				type="button"
				class="nxe-iconbtn"
				:aria-label="t('Close')"
				@click="dlg?.close()">
				<X :size="18" aria-hidden="true" />
			</button>
		</header>
		<form class="nxe-place" @submit.prevent="save">
			<label for="nxe-place">{{ t('Town or address') }}</label>
			<input
				id="nxe-place"
				v-model="place"
				type="text"
				maxlength="200"
				autocomplete="address-level2">
			<p v-if="error" class="nxe-place__error" role="alert">
				{{ error }}
			</p>
			<button type="submit" class="nxe-btn" :disabled="busy || !place.trim()">
				{{ t('Save') }}
			</button>
		</form>
	</dialog>
</template>
