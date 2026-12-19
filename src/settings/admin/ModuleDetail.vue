<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { AnnouncementRecord } from '../components/AnnouncementsEditor.vue'
import type { AppInfo } from '../components/AppOrder.vue'
import type { Option } from '../components/ChipPicker.vue'
import type { GroupDefault } from '../components/GroupDefaults.vue'
import type { ShortcutRecord } from '../components/ShortcutsEditor.vue'
import type { SaveState, Values } from '../useConfig'
import type { Tile } from './modules'

import NcCheckboxRadioSwitch from '@nextcloud/vue/components/NcCheckboxRadioSwitch'
import AnnouncementsEditor from '../components/AnnouncementsEditor.vue'
import AppOrder from '../components/AppOrder.vue'
import ChipPicker from '../components/ChipPicker.vue'
import Choice from '../components/Choice.vue'
import GroupDefaults from '../components/GroupDefaults.vue'
import ShortcutsEditor from '../components/ShortcutsEditor.vue'
import Toggle from '../components/Toggle.vue'
import DesignPanel from './DesignPanel.vue'
import { CHOICES, PRESETS } from '../catalog'
import { t } from '@/shared/l10n'

/** Everything that belongs to one tile: its switch, the defaults people inherit, its editors. */
const props = defineProps<{
	tile: Tile
	values: Values
	errors: Record<string, string>
	locked: string[]
	groups: Option[]
	apps: AppInfo[]
	providers: Option[]
}>()
const emit = defineEmits<{
	(e: 'set', key: string, value: unknown, now?: boolean): void
	(e: 'lock', key: string, on: boolean): void
	(e: 'designState', s: SaveState): void
	(e: 'template', name: string): void
}>()

const on = () => !props.tile.feature || props.values[props.tile.feature] === true
const list = (k: string) => (Array.isArray(props.values[k]) ? (props.values[k] as string[]) : [])
/**
 * @param k key of a list of records
 */
function records<T>(k: string): T[] {
	return Array.isArray(props.values[k]) ? (props.values[k] as unknown as T[]) : []
}
const maxPinned = () => Number(props.values.rail_max_pinned) || 12
const set = (key: string, value: unknown, now = true) => emit('set', key, value, now)
</script>

<template>
	<section class="nxe-detail" :aria-labelledby="'nxe-detail-' + tile.id">
		<header class="nxe-detail__head">
			<span class="nxe-detail__icon" :class="{ 'is-off': !on() }"><component :is="tile.icon" :size="22" aria-hidden="true" /></span>
			<h2 :id="'nxe-detail-' + tile.id">
				{{ tile.label() }}
			</h2>
			<NcCheckboxRadioSwitch
				v-if="tile.feature"
				type="switch"
				:modelValue="on()"
				@update:modelValue="set(tile.feature!, $event)">
				<span class="hidden-visually">{{ tile.label() }}</span>
			</NcCheckboxRadioSwitch>
		</header>
		<p class="nxe-detail__desc">
			{{ tile.description() }}
		</p>
		<p v-if="tile.feature && errors[tile.feature]" class="nxe-setting__error" role="alert">
			{{ errors[tile.feature] }}
		</p>

		<template v-if="on()">
			<div v-if="tile.presets.length" class="nxe-detail__block">
				<h3 class="nxe-subhead">
					{{ t('Defaults for everyone') }}
				</h3>
				<template v-for="key in tile.presets" :key="key">
					<Choice
						v-if="CHOICES[key]"
						:name="key"
						:modelValue="String(values[key])"
						:label="CHOICES[key]!().label"
						:options="CHOICES[key]!().options"
						:error="errors[key]"
						lockable
						:locked="locked.includes(key)"
						@update:modelValue="set(key, $event)"
						@update:locked="emit('lock', key, $event)" />
					<Toggle
						v-else-if="PRESETS[key]"
						:modelValue="values[key] === true"
						:label="PRESETS[key]!().label"
						:error="errors[key]"
						lockable
						:locked="locked.includes(key)"
						@update:modelValue="set(key, $event)"
						@update:locked="emit('lock', key, $event)" />
				</template>
			</div>

			<div v-if="tile.editors.includes('railApps')" class="nxe-detail__block">
				<AppOrder
					:modelValue="list('rail_default_pinned')"
					:apps="apps"
					:max="maxPinned()"
					:label="t('Pinned apps for new people')"
					@update:modelValue="set('rail_default_pinned', $event, false)" />
				<p v-if="errors.rail_default_pinned" class="nxe-setting__error" role="alert">
					{{ errors.rail_default_pinned }}
				</p>
				<h3 class="nxe-subhead">
					{{ t('Starting apps per group') }}
				</h3>
				<GroupDefaults
					:modelValue="records<GroupDefault>('group_rail_defaults')"
					:groups="groups"
					:apps="apps"
					:max="maxPinned()"
					:error="errors.group_rail_defaults"
					@update:modelValue="set('group_rail_defaults', $event)" />
				<div class="nxe-setting nxe-setting--row">
					<label for="nxe-max-pinned" class="nxe-setting__label">{{ t('Maximum number of pinned apps') }}</label>
					<input
						id="nxe-max-pinned"
						class="nxe-select nxe-select--number"
						type="number"
						min="3"
						max="30"
						:value="maxPinned()"
						@change="set('rail_max_pinned', Math.round(Number(($event.target as HTMLInputElement).value)))">
					<p v-if="errors.rail_max_pinned" class="nxe-setting__error" role="alert">
						{{ errors.rail_max_pinned }}
					</p>
				</div>
			</div>

			<div v-if="tile.editors.includes('providers')" class="nxe-detail__block">
				<ChipPicker
					:modelValue="list('palette_providers')"
					:options="providers"
					:label="t('Search providers')"
					:emptyText="t('All providers')"
					@update:modelValue="set('palette_providers', $event, false)" />
			</div>

			<div v-if="tile.editors.includes('announcements')" class="nxe-detail__block">
				<AnnouncementsEditor
					:modelValue="records<AnnouncementRecord>('announcements')"
					:groups="groups"
					:error="errors.announcements"
					@update:modelValue="set('announcements', $event)" />
			</div>

			<div v-if="tile.editors.includes('sharedShortcuts')" class="nxe-detail__block">
				<h3 class="nxe-subhead">
					{{ t('Shared shortcuts') }}
				</h3>
				<ShortcutsEditor
					:modelValue="records<ShortcutRecord>('shared_shortcuts')"
					:groups="groups"
					allowExternal
					:max="50"
					:error="errors.shared_shortcuts"
					@update:modelValue="set('shared_shortcuts', $event)" />
			</div>

			<DesignPanel
				v-if="tile.editors.includes('design')"
				@state="emit('designState', $event)"
				@template="emit('template', $event)" />
		</template>
	</section>
</template>
