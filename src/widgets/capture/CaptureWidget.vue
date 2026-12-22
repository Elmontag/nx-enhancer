<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { Component } from 'vue'

import axios from '@nextcloud/axios'
import { generateUrl } from '@nextcloud/router'
import { CalendarPlus, CornerDownLeft, ListTodo, NotebookPen, SquareKanban } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import NcActionButton from '@nextcloud/vue/components/NcActionButton'
import NcActions from '@nextcloud/vue/components/NcActions'
import { calendars, createItem, ensureTaskList } from '../common/caldav'
import { hasApp, widgetState } from '../common/context'
import { takeOverLocal } from '../common/sources'
import { createCard } from './deck'
import { parseCapture } from './parse'
import { locale, t } from '@/shared/l10n'
import { savePrefs } from '@/shared/prefs'

/**
 * One line to capture a note, task, event or card; the kind is remembered for the person.
 * Dates in the text ("tomorrow 4 pm") become the due date or the time of the event.
 */
type Kind = 'note' | 'task' | 'card' | 'event'
interface KindInfo { id: Kind, label: string, icon: Component, placeholder: string }
const kinds = computed<KindInfo[]>(() => ([
	hasApp('notes') ? { id: 'note', label: t('Note'), icon: NotebookPen, placeholder: t('Write something down …') } : null,
	hasApp('tasks') ? { id: 'task', label: t('Task'), icon: ListTodo, placeholder: t('What needs doing? (e.g. tomorrow 4 pm)') } : null,
	hasApp('deck') ? { id: 'card', label: t('Card (Deck)'), icon: SquareKanban, placeholder: t('New card for Deck') } : null,
	hasApp('calendar') ? { id: 'event', label: t('Event'), icon: CalendarPlus, placeholder: t('e.g. Dentist tomorrow 3:30 pm') } : null,
] as Array<KindInfo | null>).filter((k): k is KindInfo => !!k))

const legacy = takeOverLocal<string>('capture.kind')
const remembered = widgetState().captureKind || legacy || ''
if (!widgetState().captureKind && legacy) {
	savePrefs({ capture_kind: legacy }).catch(() => undefined)
}
const kind = ref<Kind>((kinds.value.find((k) => k.id === remembered) ?? kinds.value[0])?.id ?? 'note')
const current = computed(() => kinds.value.find((k) => k.id === kind.value) ?? kinds.value[0])
const text = ref('')
const busy = ref(false)
const field = ref<HTMLInputElement | null>(null)
// The frame belongs to the whole entry. Designs give every text field one of its own; a style on
// the element is the only thing that wins over all of them, own designs included
const BARE = { background: 'transparent !important', boxShadow: 'none !important', border: '0 !important', outline: '0 !important' }
const status = ref<{ ok: boolean, text: string, href?: string } | null>(null)
const parsed = computed(() => parseCapture(text.value))
const when = computed(() => {
	const p = parsed.value
	if (!text.value.trim() || kind.value === 'note' || !p.at) {
		return ''
	}
	const d = p.allDay
		? p.at.toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' })
		: p.at.toLocaleString(locale(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
	return kind.value === 'event' ? t('Event on {date}', { date: d }) : t('due {date}', { date: d })
})

/**
 * Chooses what to capture.
 *
 * @param k the kind
 */
function choose(k: Kind) {
	kind.value = k
	savePrefs({ capture_kind: k }).catch(() => undefined)
	status.value = null
	field.value?.focus()
}
/**
 * A calendar the person can write to for this component.
 *
 * @param comp VEVENT or VTODO
 */
async function writableCalendar(comp: 'VEVENT' | 'VTODO') {
	const list = (await calendars()).filter((c) => c.writable && !c.generated && c.enabled && c.comps.includes(comp))
	if (!list.length) {
		throw new Error('no calendar')
	}
	return list[0]!
}
/** Saves what was typed. */
async function submit() {
	const value = text.value.trim()
	if (!value || busy.value) {
		return
	}
	busy.value = true
	status.value = null
	const p = parsed.value
	const title = p.title || value
	try {
		let href: string
		if (kind.value === 'note') {
			const r = await axios.post(generateUrl('/apps/notes/api/v1/notes'), { title: value.split('\n')[0]!.slice(0, 100), content: value })
			href = generateUrl('/apps/notes/note/{id}', { id: Number(r.data?.id) || 0 })
		} else if (kind.value === 'task') {
			await createItem(await ensureTaskList(t('Tasks')), 'VTODO', title, p.at, p.allDay)
			href = generateUrl('/apps/tasks/')
		} else if (kind.value === 'card') {
			href = await createCard(title, p.at)
		} else {
			await createItem(await writableCalendar('VEVENT'), 'VEVENT', title, p.at ?? new Date(), p.at ? p.allDay : true)
			href = generateUrl('/apps/calendar/')
		}
		text.value = ''
		status.value = { ok: true, text: t('{kind} saved', { kind: current.value?.label ?? '' }), href }
	} catch {
		status.value = { ok: false, text: t('Could not save. Please try again.') }
	} finally {
		busy.value = false
		field.value?.focus()
	}
}
</script>

<template>
	<form v-if="kinds.length && current" class="nxe-cap-w" @submit.prevent="submit">
		<div class="nxe-cap">
			<NcActions
				v-if="kinds.length > 1"
				class="nxe-cap__sel"
				:menuName="current.label"
				:aria-label="t('Kind: {kind}, change', { kind: current.label })"
				variant="tertiary">
				<template #icon>
					<component :is="current.icon" :size="16" aria-hidden="true" />
				</template>
				<NcActionButton
					v-for="k in kinds"
					:key="k.id"
					type="radio"
					:modelValue="kind === k.id"
					closeAfterClick
					@click="choose(k.id)">
					<template #icon>
						<component :is="k.icon" :size="16" aria-hidden="true" />
					</template>
					{{ k.label }}
				</NcActionButton>
			</NcActions>
			<span v-else class="nxe-cap__one">
				<component :is="current.icon" :size="16" aria-hidden="true" /> {{ current.label }}
			</span>
			<label for="nxe-capture-text" class="hidden-visually">{{ t('New {kind}', { kind: current.label }) }}</label>
			<input
				id="nxe-capture-text"
				ref="field"
				v-model="text"
				class="nxe-cap__in"
				:style="BARE"
				maxlength="500"
				autocomplete="off"
				:disabled="busy"
				:placeholder="current.placeholder"
				aria-describedby="nxe-capture-hint">
			<button
				v-if="text.trim()"
				type="submit"
				class="nxe-cap__go"
				:disabled="busy"
				:aria-label="t('Save')"
				:title="t('Save') + ' (' + t('Enter') + ')'">
				<CornerDownLeft :size="16" aria-hidden="true" />
			</button>
		</div>
		<p id="nxe-capture-hint" class="nxe-cap__hint" aria-live="polite">
			<template v-if="status">
				<span :class="status.ok ? '' : 'nxe-error'">{{ status.text }}</span>
				<template v-if="status.href">
					· <a :href="status.href">{{ t('Open') }}</a>
				</template>
			</template>
			<template v-else-if="when">
				{{ when }}
			</template>
		</p>
	</form>
	<p v-else class="nxe-quiet">
		{{ t('Enable Notes, Tasks, Deck or Calendar to capture things here.') }}
	</p>
</template>
