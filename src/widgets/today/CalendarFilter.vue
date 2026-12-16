<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { Calendar } from '../common/caldav'

import { SlidersHorizontal } from 'lucide-vue-next'
import { computed } from 'vue'
import NcActionCaption from '@nextcloud/vue/components/NcActionCaption'
import NcActionCheckbox from '@nextcloud/vue/components/NcActionCheckbox'
import NcActions from '@nextcloud/vue/components/NcActions'
import { t } from '@/shared/l10n'

/** Which calendars appear on the start page: those enabled in the Calendar app, minus the ones hidden here. */
const props = defineProps<{ calendars: Calendar[], hidden: string[] }>()
const emit = defineEmits<{ (e: 'change', keys: string[]): void }>()
const list = computed(() => props.calendars.filter((c) => c.enabled && !c.generated && (c.comps.includes('VEVENT') || c.comps.includes('VTODO'))))
const offInApp = computed(() => props.calendars.filter((c) => !c.enabled && !c.generated).length)

/**
 *
 * @param c
 * @param on
 */
function toggle(c: Calendar, on: boolean) {
	emit('change', on ? props.hidden.filter((k) => k !== c.key) : [...props.hidden, c.key])
}
</script>

<template>
	<NcActions :aria-label="t('Choose calendars')" variant="tertiary">
		<template #icon>
			<SlidersHorizontal :size="16" aria-hidden="true" />
		</template>
		<NcActionCaption :name="t('Shown on the start page')" />
		<NcActionCheckbox
			v-for="c in list"
			:key="c.key"
			:modelValue="!hidden.includes(c.key)"
			@update:modelValue="toggle(c, $event)">
			{{ c.name }}
		</NcActionCheckbox>
		<NcActionCaption v-if="offInApp" :name="t('{count} hidden in the Calendar app', { count: offInApp })" />
	</NcActions>
</template>
