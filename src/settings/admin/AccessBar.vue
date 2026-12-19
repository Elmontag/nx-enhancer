<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { Option } from '../components/ChipPicker.vue'
import type { Values } from '../useConfig'

import { ChevronDown, Users } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import ChipPicker from '../components/ChipPicker.vue'
import Toggle from '../components/Toggle.vue'
import { n, t } from '@/shared/l10n'

/** Who gets the interface: in the head of the page, because it is about all modules at once. */
const props = defineProps<{ values: Values, errors: Record<string, string>, groups: Option[] }>()
const emit = defineEmits<{ (e: 'set', key: string, value: unknown, now?: boolean): void }>()

const open = ref(false)
const chosen = computed(() => (Array.isArray(props.values.enabled_groups) ? (props.values.enabled_groups as string[]) : []))
const summary = computed(() => (chosen.value.length ? n('%n group', '%n groups', chosen.value.length) : t('Everyone')))
</script>

<template>
	<div class="nxe-access">
		<button
			type="button"
			class="nxe-access__toggle"
			:aria-expanded="open"
			aria-controls="nxe-access-panel"
			@click="open = !open">
			<Users :size="16" aria-hidden="true" />
			<span>{{ t('For') }} <b>{{ summary }}</b></span>
			<ChevronDown :size="16" aria-hidden="true" :class="{ 'is-open': open }" />
		</button>
		<div v-show="open" id="nxe-access-panel" class="nxe-access__panel">
			<ChipPicker
				:modelValue="chosen"
				:options="groups"
				:label="t('Groups')"
				:emptyText="t('Everyone')"
				:placeholder="t('Search groups …')"
				@update:modelValue="emit('set', 'enabled_groups', $event, false)" />
			<p v-if="errors.enabled_groups" class="nxe-setting__error" role="alert">
				{{ errors.enabled_groups }}
			</p>
			<Toggle
				:modelValue="values.allow_optout === true"
				:label="t('People may switch it off for themselves')"
				:error="errors.allow_optout"
				@update:modelValue="emit('set', 'allow_optout', $event, true)" />
		</div>
	</div>
</template>
