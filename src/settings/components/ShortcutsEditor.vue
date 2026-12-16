<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { Option } from './ChipPicker.vue'
import type { ShortcutIcon as IconName } from '@/shared/types'

import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import ChipPicker from './ChipPicker.vue'
import ShortcutImage from './ShortcutImage.vue'
import ShortcutIcon from '@/shell/features/shortcuts/ShortcutIcon.vue'
import { uploadIcon } from './shortcutImage'
import { t } from '@/shared/l10n'
import { SHORTCUT_ICONS } from '@/shared/types'
import { SHORTCUT_ICON } from '@/shell/features/shortcuts/icons'

export interface ShortcutRecord { id: string, title: string, url: string, icon?: IconName, image?: string, tint?: boolean, groups?: string[] }

/**
 * Shortcut list editor. For the administration (shared, with groups, https allowed)
 * and for people's own shortcuts (pages of this cloud only).
 */
const props = defineProps<{ modelValue: ShortcutRecord[], groups?: Option[] | null, allowExternal: boolean, max: number, error?: string }>()
const emit = defineEmits<{ (e: 'update:modelValue', v: ShortcutRecord[]): void }>()

const editing = ref<ShortcutRecord | null>(null)
const isNew = ref(false)
const file = ref<File | null>(null)
const saving = ref(false)
const problem = ref('')
const urlError = computed(() => {
	const u = editing.value?.url.trim() ?? ''
	if (!u) { return '' }
	if (u.startsWith('/') && !u.startsWith('//')) { return '' }
	if (props.allowExternal && /^https:\/\/[^\s/]+/.test(u)) { return '' }
	return props.allowExternal ? t('Use a page of this cloud (/apps/…) or an https address.') : t('Use a page of this cloud, for example /apps/files/…')
})
/**
 *
 * @param u
 */
function toPath(u: string) {
	// pasted full addresses of this cloud become paths
	try {
		const url = new URL(u)
		if (url.origin === window.location.origin) { return url.pathname + url.search + url.hash }
	} catch { /* not absolute */ }
	return u
}
const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)

/**
 *
 */
function create() {
	isNew.value = true
	file.value = null
	problem.value = ''
	editing.value = { id: newId(), title: '', url: '', icon: 'link', groups: [] }
}
/**
 *
 * @param s
 */
function edit(s: ShortcutRecord) {
	isNew.value = false
	file.value = null
	problem.value = ''
	editing.value = { icon: 'link', groups: [], ...s }
}
/** Saves the form; a new picture is uploaded first. */
async function save() {
	const s = editing.value
	if (!s || saving.value || !s.title.trim() || urlError.value || !s.url.trim()) { return }
	const rec: ShortcutRecord = { id: s.id, title: s.title.trim(), url: toPath(s.url.trim()), icon: s.icon ?? 'link' }
	if (props.groups && s.groups?.length) { rec.groups = s.groups }
	if (file.value) {
		saving.value = true
		problem.value = ''
		try {
			s.image = await uploadIcon(file.value)
			file.value = null
		} catch (e) {
			problem.value = (e as Error).message
			return
		} finally {
			saving.value = false
		}
	}
	if (s.image) {
		rec.image = s.image
		rec.tint = s.tint === true
	}
	emit('update:modelValue', isNew.value ? [...props.modelValue, rec] : props.modelValue.map((x) => (x.id === s.id ? rec : x)))
	editing.value = null
}
/**
 *
 * @param i
 * @param d
 */
function move(i: number, d: number) {
	const list = [...props.modelValue]
	const j = i + d
	if (j < 0 || j >= list.length) { return }
	[list[i], list[j]] = [list[j]!, list[i]!]
	emit('update:modelValue', list)
}
const groupName = (id: string) => props.groups?.find((g) => g.id === id)?.name ?? id
</script>

<template>
	<div class="nxe-records">
		<ul v-if="modelValue.length" class="nxe-records__list">
			<li v-for="(s, i) in modelValue" :key="s.id">
				<ShortcutIcon
					class="nxe-records__icon"
					:shortcut="{ icon: 'link', ...s }"
					:size="18"
					:base="allowExternal ? 'admin/' : ''" />
				<span class="nxe-records__main">
					<b>{{ s.title }}</b>
					<small>{{ s.url }}<template v-if="groups"> · {{ s.groups?.length ? s.groups.map(groupName).join(', ') : t('Everyone') }}</template></small>
				</span>
				<NcButton
					variant="tertiary"
					:disabled="i === 0"
					:aria-label="t('Move {name} up', { name: s.title })"
					@click="move(i, -1)">
					<template #icon>
						<ArrowUp :size="16" />
					</template>
				</NcButton>
				<NcButton
					variant="tertiary"
					:disabled="i === modelValue.length - 1"
					:aria-label="t('Move {name} down', { name: s.title })"
					@click="move(i, 1)">
					<template #icon>
						<ArrowDown :size="16" />
					</template>
				</NcButton>
				<NcButton variant="tertiary" :aria-label="t('Edit {name}', { name: s.title })" @click="edit(s)">
					<template #icon>
						<Pencil :size="16" />
					</template>
				</NcButton>
				<NcButton variant="tertiary" :aria-label="t('Delete {name}', { name: s.title })" @click="emit('update:modelValue', modelValue.filter((x) => x.id !== s.id))">
					<template #icon>
						<Trash2 :size="16" />
					</template>
				</NcButton>
			</li>
		</ul>
		<p v-else class="nxe-setting__desc nxe-records__empty">
			{{ t('No shortcuts yet.') }}
		</p>
		<NcButton v-if="!editing" :disabled="modelValue.length >= max" @click="create">
			<template #icon>
				<Plus :size="16" />
			</template>
			{{ t('New shortcut') }}
		</NcButton>

		<form v-if="editing" class="nxe-recform" @submit.prevent="save">
			<label for="nxe-sc-title">{{ t('Name') }}</label>
			<input
				id="nxe-sc-title"
				v-model="editing.title"
				class="nxe-select"
				maxlength="80"
				required>
			<label for="nxe-sc-url">{{ t('Address') }}</label>
			<input
				id="nxe-sc-url"
				v-model="editing.url"
				class="nxe-select"
				maxlength="2048"
				required
				:aria-invalid="!!urlError"
				:placeholder="allowExternal ? '/apps/deck/board/1 or https://…' : '/apps/deck/board/1'">
			<p v-if="urlError" class="nxe-setting__error" role="alert">
				{{ urlError }}
			</p>
			<fieldset v-if="!file && !editing.image" class="nxe-iconpick">
				<legend>{{ t('Icon') }}</legend>
				<label v-for="ic in SHORTCUT_ICONS" :key="ic" :title="ic">
					<input
						v-model="editing.icon"
						type="radio"
						name="nxe-sc-icon"
						:value="ic"
						:aria-label="ic">
					<component :is="SHORTCUT_ICON[ic]" :size="18" aria-hidden="true" />
				</label>
			</fieldset>
			<ShortcutImage
				v-if="allowExternal"
				v-model:file="file"
				:image="editing.image"
				:tint="editing.tint === true"
				@update:tint="editing.tint = $event"
				@remove="file = null; editing.image = undefined; editing.tint = false" />
			<ChipPicker
				v-if="groups"
				v-model="editing.groups!"
				:options="groups"
				:label="t('For')"
				:emptyText="t('Everyone')"
				:placeholder="t('Search groups …')" />
			<p v-if="problem" class="nxe-setting__error" role="alert">
				{{ problem }}
			</p>
			<div class="nxe-actions">
				<NcButton type="submit" variant="primary" :disabled="saving || !editing.title.trim() || !editing.url.trim() || !!urlError">
					{{ t('Save') }}
				</NcButton>
				<NcButton variant="tertiary" @click="editing = null">
					{{ t('Cancel') }}
				</NcButton>
			</div>
		</form>
		<p v-if="error" class="nxe-setting__error" role="alert">
			{{ error }}
		</p>
	</div>
</template>
