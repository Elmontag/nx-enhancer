<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { CalTask } from '../common/caldav'
import type { DeckCard } from './deck'

import { generateUrl } from '@nextcloud/router'
import { Check } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import ItemRow from '../common/ItemRow.vue'
import WidgetBody from '../common/WidgetBody.vue'
import WidgetHead from '../common/WidgetHead.vue'
import { completeTask, openTasks } from '../common/caldav'
import { hasApp } from '../common/context'
import { dayText, sinceText } from '../common/days'
import { hiddenCalendars, isShown } from '../common/hiddenCalendars'
import { useLoader } from '../common/useLoader'
import { dueCards, markDone } from './deck'
import { byUrgency, isDueToday, isOverdue } from './order'
import { n, t } from '@/shared/l10n'

/** Open tasks, most urgent first, to tick off right here; with Deck also its cards that are due. One of the two apps is enough. */
const LIMIT = 6
const ALL = generateUrl(hasApp('tasks') ? '/apps/tasks/' : '/apps/deck/')
interface Todo { key: string, title: string, list: string, due: Date | null, href: string, done: () => Promise<void> }

const { data: found, loading, error, reload } = useLoader<{ tasks: CalTask[], cards: DeckCard[] }>(async () => {
	const [tasks, cards] = await Promise.all([
		hasApp('tasks') ? openTasks(isShown) : Promise.resolve([] as CalTask[]),
		hasApp('deck') ? dueCards().catch(() => []) : Promise.resolve([] as DeckCard[]),
	])
	return { tasks, cards }
}, 5 * 60 * 1000, 'tasks')
const data = computed(() => {
	if (!found.value) {
		return null
	}
	const { tasks, cards } = found.value
	return byUrgency<Todo>([
		...tasks.map((x: CalTask) => ({ key: x.href, title: x.title, list: x.calendar.name, due: x.due, href: generateUrl('/apps/tasks/'), done: () => completeTask(x) })),
		...cards.map((c) => ({ key: 'deck' + c.id, title: c.title, list: c.board || t('Deck'), due: c.due, href: c.href, done: () => markDone(c.id) })),
	])
})
watch(hiddenCalendars, () => reload())

const busy = ref(new Set<string>())
const doneKeys = ref(new Set<string>())
const failed = ref(false)
const now = () => new Date()
const open = computed(() => (data.value ?? []).filter((x) => !doneKeys.value.has(x.key)))
const dueToday = computed(() => open.value.filter((x) => isDueToday(x.due, now())).length)
const late = computed(() => open.value.filter((x) => isOverdue(x.due, now())).length)
const count = computed(() => dueToday.value ? n('%n due today', '%n due today', dueToday.value) : late.value ? n('%n overdue', '%n overdue', late.value) : '')
const rest = computed(() => Math.max(0, (data.value?.length ?? 0) - LIMIT))
const meta = (x: Todo) => !x.due ? t('no date') : isOverdue(x.due, now()) ? sinceText(x.due, now()) : dayText(x.due, now())

/**
 * Ticks a task off; it stays crossed out for a moment, then the list loads again.
 *
 * @param x the task
 */
async function done(x: Todo) {
	busy.value = new Set([...busy.value, x.key])
	failed.value = false
	try {
		await x.done()
		doneKeys.value = new Set([...doneKeys.value, x.key])
		setTimeout(reload, 1200)
	} catch {
		failed.value = true
	} finally {
		const next = new Set(busy.value)
		next.delete(x.key)
		busy.value = next
	}
}
</script>

<template>
	<WidgetHead :count="count" :more="{ label: t('All'), href: ALL }" />
	<WidgetBody
		:loading="loading"
		:error="error"
		:empty="!data?.length"
		:emptyText="t('All done')"
		@retry="reload">
		<ul class="nxe-list">
			<ItemRow
				v-for="x in (data ?? []).slice(0, LIMIT)"
				:key="x.key"
				:title="x.title"
				:sub="x.list"
				:href="x.href"
				:meta="meta(x)"
				:late="isOverdue(x.due, now())"
				:busy="busy.has(x.key)"
				:done="doneKeys.has(x.key)">
				<template #lead>
					<button
						type="button"
						class="nxe-check nxe-check--box"
						:aria-pressed="doneKeys.has(x.key)"
						:disabled="busy.has(x.key) || doneKeys.has(x.key)"
						:aria-label="t('Mark as done: {title}', { title: x.title })"
						@click="done(x)">
						<Check :size="14" aria-hidden="true" />
					</button>
				</template>
			</ItemRow>
		</ul>
		<p v-if="failed" class="nxe-error" role="alert">
			{{ t('The task could not be changed.') }}
		</p>
		<a v-if="rest" class="nxe-hint" :href="ALL">{{ n('%n more task', '%n more tasks', rest) }}</a>
	</WidgetBody>
</template>
