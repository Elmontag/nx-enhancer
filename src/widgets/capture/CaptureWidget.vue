<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { Component } from 'vue'
import type { Board } from './deck'

import axios from '@nextcloud/axios'
import { generateUrl } from '@nextcloud/router'
import { CalendarPlus, CornerDownLeft, ListTodo, NotebookPen, SquareKanban, Users } from 'lucide-vue-next'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import NcActionButton from '@nextcloud/vue/components/NcActionButton'
import NcActionCaption from '@nextcloud/vue/components/NcActionCaption'
import NcActions from '@nextcloud/vue/components/NcActions'
import { createItem, eventCalendar, taskList } from '../common/caldav'
import { hasApp, uid, widgetState } from '../common/context'
import { takeOverLocal } from '../common/sources'
import { boards, createCard, pickBoard } from './deck'
import { describe, parseCapture } from './parse'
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
// Deck has no default board: the target is named while typing and can be changed in the menu
const decks = ref<Board[] | null>(null)
const chosen = ref(widgetState().captureBoard)
const board = computed(() => decks.value && pickBoard(decks.value, chosen.value, uid()))
/** Asks Deck for the boards, once. */
async function loadBoards(): Promise<void> {
	decks.value ??= await boards()
}
const onBoard = computed(() => (kind.value === 'card' && board.value ? t('Board: {name}', { name: board.value.title }) : ''))
const when = computed(() => {
	const p = parsed.value
	if (!text.value.trim() || kind.value === 'note') {
		return ''
	}
	if (kind.value === 'event') {
		return p.at ? t('Event on {date}', { date: describe(p, locale()) }) : t('Event') + ': ' + t('today, all day')
	}
	if (!p.at) {
		return onBoard.value
	}
	return [t('due {date}', { date: describe(p, locale(), true) }), onBoard.value].filter(Boolean).join(' · ')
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
// what was said about the last entry makes room for the hint of the next one
watch(text, (now) => {
	if (now) {
		status.value = null
	}
})
// Good news leaves by itself, but never while someone is on it (its link would vanish under the
// pointer). An error stays until the next entry is typed.
const SHOWN = 8000
const FADE = 400 // as long as the transition in widgets.scss
const held = ref(false)
const fading = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined
watch([status, held], () => {
	clearTimeout(timer)
	fading.value = false
	if (!status.value) {
		held.value = false // what goes away under the pointer tells nobody that it was left
	} else if (status.value.ok && !held.value) {
		timer = setTimeout(() => {
			fading.value = true
			timer = setTimeout(() => { status.value = null }, FADE)
		}, SHOWN)
	}
})
onBeforeUnmount(() => clearTimeout(timer))
watch(() => kind.value === 'card' && !!text.value.trim(), (needed) => {
	if (needed) {
		loadBoards().catch(() => undefined)
	}
})
/**
 * Chooses the board for cards.
 *
 * @param id id of the board
 */
function chooseBoard(id: number) {
	chosen.value = id
	savePrefs({ capture_board: id }).catch(() => undefined)
	status.value = null
	field.value?.focus()
}
/** What to say when there is nowhere to save to. */
class NoTarget extends Error {}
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
		let place = ''
		if (kind.value === 'note') {
			const r = await axios.post(generateUrl('/apps/notes/api/v1/notes'), { title: value.split('\n')[0]!.slice(0, 100), content: value })
			href = generateUrl('/apps/notes/note/{id}', { id: Number(r.data?.id) || 0 })
		} else if (kind.value === 'task') {
			const list = await taskList(t('Tasks'))
			await createItem(list, 'VTODO', title, p.end ?? p.at, p.allDay)
			place = list.name
			href = generateUrl('/apps/tasks/')
		} else if (kind.value === 'card') {
			await loadBoards()
			if (!board.value) {
				decks.value = null // the next try asks again
				throw new NoTarget(t('There is no board you can add cards to. Create one in Deck first.'))
			}
			const card = await createCard(board.value, title, p.end ?? p.at, p.allDay)
			if (!card) {
				throw new NoTarget(t('The board “{place}” has no list yet. Create one in Deck first.', { place: board.value.title }))
			}
			href = card.href
			place = card.place
		} else {
			const cal = await eventCalendar()
			if (!cal) {
				throw new NoTarget(t('There is no calendar you can add events to.'))
			}
			await createItem(cal, 'VEVENT', title, p.at ?? new Date(), p.at ? p.allDay : true, p.end)
			window.dispatchEvent(new CustomEvent('nxe:event')) // Today shows it at once
			place = cal.name
			href = generateUrl('/apps/calendar/')
		}
		text.value = ''
		status.value = { ok: true, text: place ? t('{kind} saved in “{place}”', { kind: current.value?.label ?? '', place }) : t('{kind} saved', { kind: current.value?.label ?? '' }), href }
	} catch (e) {
		status.value = { ok: false, text: e instanceof NoTarget ? e.message : t('Could not save. Please try again.') }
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
				variant="tertiary"
				@open="kind === 'card' && loadBoards().catch(() => undefined)">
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
						<component
							:is="k.icon"
							class="nxe-menu-icon"
							:size="16"
							aria-hidden="true" />
					</template>
					{{ k.label }}
				</NcActionButton>
				<template v-if="kind === 'card' && decks && decks.length > 1">
					<NcActionCaption :name="t('Add cards to')" />
					<NcActionButton
						v-for="b in decks"
						:key="'b' + b.id"
						type="radio"
						:modelValue="board?.id === b.id"
						closeAfterClick
						@click="chooseBoard(b.id)">
						<template #icon>
							<component
								:is="b.owner === uid() ? SquareKanban : Users"
								class="nxe-menu-icon"
								:size="16"
								aria-hidden="true" />
						</template>
						{{ b.title }}
					</NcActionButton>
				</template>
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
			<span
				v-if="status"
				class="nxe-cap__said"
				:class="{ 'is-fading': fading }"
				@mouseenter="held = true"
				@mouseleave="held = false"
				@focusin="held = true"
				@focusout="held = false">
				<span :class="status.ok ? '' : 'nxe-error'">{{ status.text }}</span>
				<template v-if="status.href">
					· <a :href="status.href">{{ t('Open') }}</a>
				</template>
			</span>
			<template v-else-if="when">
				{{ when }}
			</template>
		</p>
	</form>
	<p v-else class="nxe-quiet">
		{{ t('Enable Notes, Tasks, Deck or Calendar to capture things here.') }}
	</p>
</template>
