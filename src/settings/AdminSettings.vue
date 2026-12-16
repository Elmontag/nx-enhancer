<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { AnnouncementRecord } from './components/AnnouncementsEditor.vue'
import type { AppInfo } from './components/AppOrder.vue'
import type { Option } from './components/ChipPicker.vue'
import type { GroupDefault } from './components/GroupDefaults.vue'
import type { ShortcutRecord } from './components/ShortcutsEditor.vue'
import type { Values } from './useConfig'

import { computed, onMounted, ref } from 'vue'
import NcNoteCard from '@nextcloud/vue/components/NcNoteCard'
import NcSettingsSection from '@nextcloud/vue/components/NcSettingsSection'
import AnnouncementsEditor from './components/AnnouncementsEditor.vue'
import AppOrder from './components/AppOrder.vue'
import ChipPicker from './components/ChipPicker.vue'
import Choice from './components/Choice.vue'
import GroupDefaults from './components/GroupDefaults.vue'
import SaveIndicator from './components/SaveIndicator.vue'
import ShortcutsEditor from './components/ShortcutsEditor.vue'
import Toggle from './components/Toggle.vue'
import { CHOICES, FEATURES, PRESETS } from './catalog'
import { useConfig } from './useConfig'
import { ocs } from '@/shared/api'
import { t } from '@/shared/l10n'

const props = defineProps<{ initial: { values: Values, groups: Option[], apps: AppInfo[] } }>()
const { values, errors, state, set } = useConfig('apps/nxenhancer/api/v1/admin/config', props.initial.values)

const bool = (k: string) => values[k] === true
const list = (k: string) => (Array.isArray(values[k]) ? (values[k] as string[]) : [])
const locked = computed(() => list('locked_keys'))
const setLocked = (key: string, on: boolean) => set('locked_keys', on ? [...locked.value, key] : locked.value.filter((k) => k !== key), true)

const providers = ref<Option[]>([])
onMounted(async () => {
	try {
		// The admin's own provider list; providers are the same for everyone, the results are not
		const list = await ocs<Array<{ id?: unknown, name?: unknown }>>('GET', 'search/providers')
		providers.value = (list ?? []).filter((p) => typeof p.id === 'string').map((p) => ({ id: String(p.id), name: String(p.name ?? p.id) }))
	} catch {
		providers.value = []
	}
})
const maxPinned = computed(() => Number(values.rail_max_pinned) || 12)
/**
 *
 * @param k
 */
function records<T>(k: string): T[] {
	return Array.isArray(values[k]) ? (values[k] as unknown as T[]) : []
}
</script>

<template>
	<div class="nxe-settings">
		<SaveIndicator :state="state" class="nxe-settings__state" />

		<NcSettingsSection :name="t('Modules')" :description="t('Each module can be switched off on its own. Nextcloud and all apps keep working without them.')">
			<div class="nxe-grid">
				<Toggle
					v-for="(entry, key) in FEATURES"
					:key="key"
					:modelValue="bool(key)"
					:label="entry().label"
					:description="entry().description"
					:error="errors[key]"
					@update:modelValue="set(key, $event, true)" />
			</div>
		</NcSettingsSection>

		<NcSettingsSection :name="t('Who gets the interface')" :description="t('Limit the enhanced interface to groups, for example to try it with a few people first.')">
			<ChipPicker
				:modelValue="list('enabled_groups')"
				:options="initial.groups"
				:label="t('Groups')"
				:emptyText="t('Everyone')"
				:placeholder="t('Search groups …')"
				@update:modelValue="set('enabled_groups', $event)" />
			<p v-if="errors.enabled_groups" class="nxe-setting__error" role="alert">
				{{ errors.enabled_groups }}
			</p>
			<Toggle
				:modelValue="bool('allow_optout')"
				:label="t('People may switch it off for themselves')"
				:description="t('In their personal settings under Appearance and accessibility.')"
				:error="errors.allow_optout"
				@update:modelValue="set('allow_optout', $event, true)" />
		</NcSettingsSection>

		<NcSettingsSection :name="t('Defaults for everyone')" :description="t('People can change these in their personal settings, unless you lock them.')">
			<Choice
				v-for="(entry, key) in CHOICES"
				:key="key"
				:name="key"
				:modelValue="String(values[key])"
				:label="entry().label"
				:description="entry().description"
				:options="entry().options"
				:error="errors[key]"
				lockable
				:locked="locked.includes(key)"
				@update:modelValue="set(key, $event, true)"
				@update:locked="setLocked(key, $event)" />
			<Toggle
				v-for="(entry, key) in PRESETS"
				:key="key"
				:modelValue="bool(key)"
				:label="entry().label"
				:description="entry().description"
				:error="errors[key]"
				lockable
				:locked="locked.includes(key)"
				@update:modelValue="set(key, $event, true)"
				@update:locked="setLocked(key, $event)" />
		</NcSettingsSection>

		<NcSettingsSection v-if="bool('feature_announcements')" :name="t('Announcements')" :description="t('Shown at the top of every app to the people you choose, for example maintenance windows, a family reminder or news for a team. Critical announcements cannot be dismissed until they end.')">
			<AnnouncementsEditor
				:modelValue="records<AnnouncementRecord>('announcements')"
				:groups="initial.groups"
				:error="errors.announcements"
				@update:modelValue="set('announcements', $event as never, true)" />
		</NcSettingsSection>

		<NcSettingsSection v-if="bool('feature_shortcuts')" :name="t('Shared shortcuts')" :description="t('Links that appear in the rail and the palette of everyone or of groups: the family photo album, the team board, the intranet. People cannot change or remove them.')">
			<ShortcutsEditor
				:modelValue="records<ShortcutRecord>('shared_shortcuts')"
				:groups="initial.groups"
				allowExternal
				:max="50"
				:error="errors.shared_shortcuts"
				@update:modelValue="set('shared_shortcuts', $event as never, true)" />
		</NcSettingsSection>

		<NcSettingsSection :name="t('App rail')" :description="t('The starting set of pinned apps. Once someone arranges their own rail, theirs is kept.')">
			<AppOrder
				:modelValue="list('rail_default_pinned')"
				:apps="initial.apps"
				:max="maxPinned"
				:label="t('Pinned apps for new people')"
				@update:modelValue="set('rail_default_pinned', $event)" />
			<p v-if="errors.rail_default_pinned" class="nxe-setting__error" role="alert">
				{{ errors.rail_default_pinned }}
			</p>
			<h3 class="nxe-setting__label nxe-subhead">
				{{ t('Starting apps per group') }}
			</h3>
			<GroupDefaults
				:modelValue="records<GroupDefault>('group_rail_defaults')"
				:groups="initial.groups"
				:apps="initial.apps"
				:max="maxPinned"
				:error="errors.group_rail_defaults"
				@update:modelValue="set('group_rail_defaults', $event as never, true)" />
			<div class="nxe-setting">
				<label for="nxe-max-pinned" class="nxe-setting__label">{{ t('Maximum number of pinned apps') }}</label>
				<input
					id="nxe-max-pinned"
					class="nxe-select nxe-select--number"
					type="number"
					min="3"
					max="30"
					:value="maxPinned"
					@change="set('rail_max_pinned', Math.round(Number(($event.target as HTMLInputElement).value)), true)">
				<p v-if="errors.rail_max_pinned" class="nxe-setting__error" role="alert">
					{{ errors.rail_max_pinned }}
				</p>
			</div>
		</NcSettingsSection>

		<NcSettingsSection :name="t('Command palette')" :description="t('Which search providers the palette asks. Results always come with the rights of the person searching.')">
			<ChipPicker
				:modelValue="list('palette_providers')"
				:options="providers"
				:label="t('Search providers')"
				:emptyText="t('All providers')"
				@update:modelValue="set('palette_providers', $event)" />
			<NcNoteCard type="info">
				{{ t('Fewer providers make the palette faster on large instances.') }}
			</NcNoteCard>
		</NcSettingsSection>
	</div>
</template>
