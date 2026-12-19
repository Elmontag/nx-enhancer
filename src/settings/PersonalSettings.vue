<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { About } from './components/about'
import type { ShortcutRecord } from './components/ShortcutsEditor.vue'
import type { Background } from './liveBackground'
import type { Values } from './useConfig'

import { RotateCcw, Trash2 } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcNoteCard from '@nextcloud/vue/components/NcNoteCard'
import NcSettingsSection from '@nextcloud/vue/components/NcSettingsSection'
import AboutFooter from './components/AboutFooter.vue'
import Choice from './components/Choice.vue'
import SaveIndicator from './components/SaveIndicator.vue'
import ShortcutsEditor from './components/ShortcutsEditor.vue'
import Toggle from './components/Toggle.vue'
import { CHOICES, PRESETS } from './catalog'
import { background } from './liveBackground'
import { useConfig } from './useConfig'
import { t } from '@/shared/l10n'
import { resetPrefs } from '@/shared/prefs'
import { clearRecent } from '@/shell/features/continuity/recent'

const props = defineProps<{ initial: { about?: About, values: Values, writable: string[], locked: string[], defaults: Values, own: string[], background: Background, userThemingDisabled: boolean, hasTheme: boolean, inGroup: boolean, features: Record<string, boolean> } }>()
const { values, errors, state, set } = useConfig('apps/nxenhancer/api/v1/user/config', props.initial.values)

const can = (k: string) => props.initial.writable.includes(k)
const isLocked = (k: string) => props.initial.locked.includes(k)
const own = ref(new Set(props.initial.own))
const origin = (k: string) => isLocked(k) ? 'locked' : own.value.has(k) ? 'own' : 'default'
/**
 * A choice of one's own; null goes back to the administrator's default.
 *
 * @param key setting
 * @param value new value or null
 */
async function choose(key: string, value: string | null) {
	await set(key, value, true)
	if (errors[key]) {
		return
	}
	const next = new Set(own.value)
	if (value === null) {
		next.delete(key)
		values[key] = props.initial.defaults[key]
	} else {
		next.add(key)
	}
	own.value = next
}
background.value = props.initial.background
const BACKGROUND: Record<Background, () => string> = {
	'': () => props.initial.hasTheme ? t('Scene of the template') : t('Nextcloud default'),
	image: () => t('Own picture'),
	color: () => t('Own color'),
	none: () => t('Removed'),
}
const off = computed(() => values.optout === true)
const resetting = ref<'' | 'rail' | 'sizes' | 'all' | 'done'>('')
const feature = (k: string) => props.initial.features?.[k] === true
const presets = computed(() => Object.entries(PRESETS).filter(([k]) => (k !== 'rail_shortcuts' || feature('shortcuts')) && (k !== 'recent_sync' || feature('continuity'))))
const shortcuts = computed(() => (Array.isArray(values.shortcuts) ? values.shortcuts as ShortcutRecord[] : []))
const cleared = ref(false)
/**
 *
 */
async function forget() {
	await clearRecent()
	cleared.value = true
}

/**
 *
 * @param what
 */
async function reset(what: 'rail' | 'sizes' | 'all') {
	resetting.value = what
	if (what === 'rail') {
		await set('rail_pinned', [], true)
		await set('rail_customized', false, true)
	} else if (what === 'sizes') {
		await set('dashboard_sizes', {}, true)
	} else {
		await resetPrefs()
		window.location.reload()
		return
	}
	resetting.value = 'done'
}
</script>

<template>
	<div class="nxe-settings">
		<SaveIndicator :state="state" class="nxe-settings__state" />

		<NcSettingsSection v-if="can('optout')" :name="t('Enhanced interface')">
			<Toggle
				:modelValue="!off"
				:label="t('Use the enhanced interface')"
				:description="t('App rail, command palette, continuous playback and the dashboard layout. Switch off to get the plain Nextcloud interface back. The change applies after reloading the page.')"
				:error="errors.optout"
				@update:modelValue="set('optout', !$event, true)" />
			<p class="nxe-setting__desc">
				{{ t('Tip: adding ?nxe=off to any address switches it off for this browser only.') }}
			</p>
		</NcSettingsSection>

		<NcSettingsSection :name="t('Your preferences')" :description="t('Defaults come from your administrator. Locked settings cannot be changed.')">
			<Choice
				v-for="(entry, key) in CHOICES"
				:key="key"
				:name="key"
				:modelValue="String(values[key])"
				:label="entry().label"
				:description="entry().description"
				:options="entry().options"
				:origin="origin(key)"
				:disabled="!can(key) || off"
				:error="errors[key]"
				@update:modelValue="choose(key, $event)"
				@reset="choose(key, null)" />
			<div class="nxe-setting nxe-choice">
				<div class="nxe-choice__text">
					<span class="nxe-setting__label">{{ t('Background') }}</span>
					<p class="nxe-setting__desc">
						{{ initial.userThemingDisabled ? t('Your administration has switched off personal backgrounds.') : t('Choose it under “Background and color” on this page. A picture of your own covers the scene of the template; its colors stay.') }}
					</p>
				</div>
				<div class="nxe-choice__value">
					<b>{{ BACKGROUND[background]() }}</b>
				</div>
			</div>
			<Toggle
				v-for="[key, entry] in presets"
				:key="key"
				:modelValue="values[key] === true"
				:label="entry().label"
				:description="isLocked(key) ? entry().description + ' ' + t('(set by your administrator)') : entry().description"
				:disabled="!can(key) || off"
				:error="errors[key]"
				@update:modelValue="set(key, $event, true)" />
		</NcSettingsSection>

		<NcSettingsSection v-if="feature('shortcuts')" :name="t('Your shortcuts')" :description="t('Pages of this cloud you want to reach in one click, for example a folder, a board or a chat. Tip: in the palette (Ctrl+K), “Add a shortcut to this page” pins the page you are on.')">
			<ShortcutsEditor
				:modelValue="shortcuts"
				:allowExternal="false"
				:max="50"
				:error="errors.shortcuts"
				@update:modelValue="set('shortcuts', $event as never, true)" />
		</NcSettingsSection>

		<NcSettingsSection v-if="feature('continuity')" :name="t('Recently opened pages')" :description="t('Only you can see them. They let you continue on another device where you left off.')">
			<NcButton :disabled="cleared" @click="forget">
				<template #icon>
					<Trash2 :size="16" />
				</template>
				{{ cleared ? t('Cleared') : t('Clear the list') }}
			</NcButton>
		</NcSettingsSection>

		<NcSettingsSection :name="t('Reset')" :description="t('Go back to the defaults of your administrator.')">
			<div class="nxe-actions">
				<NcButton :disabled="!!resetting && resetting !== 'done'" @click="reset('rail')">
					<template #icon>
						<RotateCcw :size="16" />
					</template>
					{{ t('Reset pinned apps') }}
				</NcButton>
				<NcButton :disabled="!!resetting && resetting !== 'done'" @click="reset('sizes')">
					<template #icon>
						<RotateCcw :size="16" />
					</template>
					{{ t('Reset widget sizes') }}
				</NcButton>
				<NcButton variant="error" :disabled="!!resetting && resetting !== 'done'" @click="reset('all')">
					{{ t('Reset everything') }}
				</NcButton>
			</div>
			<NcNoteCard v-if="resetting === 'done'" type="success">
				{{ t('Done. Reload the page to see the change.') }}
			</NcNoteCard>
		</NcSettingsSection>
		<AboutFooter v-if="initial.about" :about="initial.about" />
	</div>
</template>
