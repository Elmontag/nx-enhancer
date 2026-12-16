<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { Option } from './ChipPicker.vue'

import { Info, OctagonAlert, Pencil, Plus, Trash2, TriangleAlert } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import ChipPicker from './ChipPicker.vue'
import { locale, t } from '@/shared/l10n'

export interface AnnouncementRecord {
	id: string
	title: string
	body?: string
	level: 'info' | 'warning' | 'critical'
	link?: string
	groups?: string[]
	start?: number
	end?: number
	dismissible?: boolean
}

/** List and editor for announcements; saving happens through the parent (whole list). */
const props = defineProps<{ modelValue: AnnouncementRecord[], groups: Option[], error?: string }>()
const emit = defineEmits<{ (e: 'update:modelValue', v: AnnouncementRecord[]): void }>()

const editing = ref<AnnouncementRecord | null>(null)
const isNew = ref(false)
const now = () => Math.floor(Date.now() / 1000)
const newId = () => Math.random().toString(36).slice(2, 10) + now().toString(36)

/**
 *
 */
function create() {
	isNew.value = true
	editing.value = { id: newId(), title: '', body: '', level: 'info', link: '', groups: [], start: 0, end: 0, dismissible: true }
}
/**
 *
 * @param a
 */
function edit(a: AnnouncementRecord) {
	isNew.value = false
	editing.value = { body: '', link: '', groups: [], start: 0, end: 0, dismissible: true, ...a }
}
/**
 *
 * @param a
 */
function clean(a: AnnouncementRecord): AnnouncementRecord {
	const out: AnnouncementRecord = { id: a.id, title: a.title.trim(), level: a.level }
	if (a.body?.trim()) { out.body = a.body.trim() }
	if (a.link?.trim()) { out.link = a.link.trim() }
	if (a.groups?.length) { out.groups = a.groups }
	if (a.start) { out.start = a.start }
	if (a.end) { out.end = a.end }
	out.dismissible = a.level === 'critical' ? false : a.dismissible !== false
	return out
}
/**
 *
 */
function save() {
	const a = editing.value
	if (!a || !a.title.trim()) {
		return
	}
	const list = props.modelValue.filter((x) => x.id !== a.id)
	emit('update:modelValue', isNew.value ? [clean(a), ...list] : props.modelValue.map((x) => (x.id === a.id ? clean(a) : x)))
	editing.value = null
}
/**
 *
 * @param a
 */
function remove(a: AnnouncementRecord) {
	emit('update:modelValue', props.modelValue.filter((x) => x.id !== a.id))
}

// <input type="datetime-local"> works with local time strings
/**
 *
 * @param ts
 */
function toLocal(ts?: number) {
	if (!ts) { return '' }
	const d = new Date(ts * 1000)
	const p = (n: number) => String(n).padStart(2, '0')
	return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}
const fromLocal = (s: string) => (s ? Math.floor(new Date(s).getTime() / 1000) : 0)
const fmt = (ts?: number) => (ts ? new Date(ts * 1000).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '')
const groupName = (id: string) => props.groups.find((g) => g.id === id)?.name ?? id
/**
 *
 * @param a
 */
function state(a: AnnouncementRecord) {
	const n = now()
	if (a.end && n >= a.end) { return t('expired') }
	if (a.start && n < a.start) { return t('from {date}', { date: fmt(a.start) }) }
	return a.end ? t('until {date}', { date: fmt(a.end) }) : t('active')
}
const ICON = { info: Info, warning: TriangleAlert, critical: OctagonAlert }
const linkError = computed(() => {
	const u = editing.value?.link?.trim() ?? ''
	return !u || (u.startsWith('/') && !u.startsWith('//')) || /^https:\/\/[^\s/]+/.test(u) ? '' : t('Use a page of this cloud (/apps/…) or an https address.')
})
const editValid = computed(() => !!editing.value?.title.trim() && !linkError.value && (!editing.value.end || !editing.value.start || editing.value.end > editing.value.start))
</script>

<template>
	<div class="nxe-records">
		<ul v-if="modelValue.length" class="nxe-records__list">
			<li v-for="a in modelValue" :key="a.id" :class="'is-' + a.level">
				<component
					:is="ICON[a.level]"
					:size="18"
					class="nxe-records__icon"
					aria-hidden="true" />
				<span class="nxe-records__main">
					<b>{{ a.title }}</b>
					<small>{{ state(a) }} · {{ a.groups?.length ? a.groups.map(groupName).join(', ') : t('Everyone') }}</small>
				</span>
				<NcButton variant="tertiary" :aria-label="t('Edit {name}', { name: a.title })" @click="edit(a)">
					<template #icon>
						<Pencil :size="16" />
					</template>
				</NcButton>
				<NcButton variant="tertiary" :aria-label="t('Delete {name}', { name: a.title })" @click="remove(a)">
					<template #icon>
						<Trash2 :size="16" />
					</template>
				</NcButton>
			</li>
		</ul>
		<p v-else class="nxe-setting__desc nxe-records__empty">
			{{ t('No announcements.') }}
		</p>
		<NcButton v-if="!editing" @click="create">
			<template #icon>
				<Plus :size="16" />
			</template>
			{{ t('New announcement') }}
		</NcButton>

		<form v-if="editing" class="nxe-recform" @submit.prevent="save">
			<label for="nxe-ann-title">{{ t('Title') }}</label>
			<input
				id="nxe-ann-title"
				v-model="editing.title"
				class="nxe-select"
				maxlength="120"
				required>
			<label for="nxe-ann-body">{{ t('Text (optional)') }}</label>
			<textarea
				id="nxe-ann-body"
				v-model="editing.body"
				class="nxe-select"
				rows="3"
				maxlength="1000" />
			<fieldset class="nxe-recform__row">
				<legend>{{ t('Importance') }}</legend>
				<label v-for="lv in (['info', 'warning', 'critical'] as const)" :key="lv" class="nxe-radio">
					<input
						v-model="editing.level"
						type="radio"
						name="nxe-ann-level"
						:value="lv">
					{{ { info: t('Information'), warning: t('Warning'), critical: t('Critical (cannot be dismissed)') }[lv] }}
				</label>
			</fieldset>
			<label for="nxe-ann-link">{{ t('Link (optional): a page of this cloud or an https address') }}</label>
			<input
				id="nxe-ann-link"
				v-model="editing.link"
				class="nxe-select"
				maxlength="2048"
				placeholder="/apps/… or https://…"
				:aria-invalid="!!linkError">
			<p v-if="linkError" class="nxe-setting__error" role="alert">
				{{ linkError }}
			</p>
			<ChipPicker
				v-model="editing.groups!"
				:options="groups"
				:label="t('For')"
				:emptyText="t('Everyone')"
				:placeholder="t('Search groups …')" />
			<div class="nxe-recform__row">
				<label>{{ t('Show from') }}
					<input
						class="nxe-select"
						type="datetime-local"
						:value="toLocal(editing.start)"
						@change="editing.start = fromLocal(($event.target as HTMLInputElement).value)">
				</label>
				<label>{{ t('until') }}
					<input
						class="nxe-select"
						type="datetime-local"
						:value="toLocal(editing.end)"
						@change="editing.end = fromLocal(($event.target as HTMLInputElement).value)">
				</label>
			</div>
			<p v-if="editing.end && editing.start && editing.end <= editing.start" class="nxe-setting__error" role="alert">
				{{ t('The end must be after the start.') }}
			</p>
			<div class="nxe-actions">
				<NcButton type="submit" variant="primary" :disabled="!editValid">
					{{ isNew ? t('Publish') : t('Save') }}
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
