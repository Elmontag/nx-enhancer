<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { Tile } from './modules'

import NcCheckboxRadioSwitch from '@nextcloud/vue/components/NcCheckboxRadioSwitch'
import { t } from '@/shared/l10n'

/** One module: opens its settings, switches it on and off where it can be. */
defineProps<{ tile: Tile, on: boolean, selected: boolean, status: string }>()
const emit = defineEmits<{ (e: 'open'): void, (e: 'toggle', on: boolean): void }>()
</script>

<template>
	<li class="nxe-module" :class="{ 'is-selected': selected, 'is-off': !on }">
		<a
			class="nxe-module__open"
			:href="'#' + tile.id"
			:aria-current="selected ? 'true' : undefined"
			@click.prevent="emit('open')">
			<span class="nxe-module__icon"><component :is="tile.icon" :size="20" aria-hidden="true" /></span>
			<span class="nxe-module__name">{{ tile.label() }}</span>
			<span class="nxe-module__status">{{ on ? status : t('Off') }}</span>
		</a>
		<NcCheckboxRadioSwitch
			v-if="tile.feature"
			class="nxe-module__switch"
			type="switch"
			:modelValue="on"
			@update:modelValue="emit('toggle', $event)">
			<span class="hidden-visually">{{ tile.label() }}</span>
		</NcCheckboxRadioSwitch>
	</li>
</template>
