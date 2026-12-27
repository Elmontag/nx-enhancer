<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { Invitation } from '../common/invitations'
import type { OpenForm, Room, WidgetItem } from '../common/sources'
import type { Action, Notice } from './notifications'

import { generateUrl } from '@nextcloud/router'
import { Bell, CalendarCheck, ClipboardList, MessageCircle, Video, X } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import ItemRow from '../common/ItemRow.vue'
import WidgetBody from '../common/WidgetBody.vue'
import WidgetHead from '../common/WidgetHead.vue'
import { hasApp, widgetState } from '../common/context'
import { accept, invitations } from '../common/invitations'
import { forget, markRead, openForms, rooms, takeOverLocal, widgetItems } from '../common/sources'
import { useLoader } from '../common/useLoader'
import { dismiss, list, run } from './notifications'
import { locale, n, t } from '@/shared/l10n'
import { savePrefs } from '@/shared/prefs'

/**
 * Everything that waits for an answer, from every source the person has: forms to fill
 * in, invitations, unread chats and the notifications of all apps (with the actions the
 * apps offer). New activity shows as one line below. Hidden here = for the person, on every device.
 */
const LIMIT = 6
const DAY = 86400000
/** server value, else what versions before 1.3.1 kept in this browser (moved once) */
function initialHidden(): Record<string, number> {
	const legacy = takeOverLocal<Record<string, number>>('inbox.hidden')
	const saved = Object.fromEntries(widgetState().inboxHidden.map((h) => [h.k, h.at]))
	if (legacy && typeof legacy === 'object') {
		const merged = { ...legacy, ...saved }
		savePrefs({ inbox_hidden: toList(merged) }).catch(() => undefined)
		return merged
	}
	return saved
}
/**
 * newest first, at most 300, only the last 60 days
 *
 * @param map
 */
function toList(map: Record<string, number>): Array<{ k: string, at: number }> {
	const now = Date.now()
	return Object.entries(map)
		.filter(([k, at]) => typeof at === 'number' && now - at < 60 * DAY && k.length <= 1100)
		.sort((x, y) => y[1] - x[1]).slice(0, 300)
		.map(([k, at]) => ({ k, at }))
}
/**
 *
 */
function initialSeen(): number {
	const legacy = takeOverLocal<number>('inbox.activitySeen')
	const saved = widgetState().inboxSeen
	if (typeof legacy === 'number' && legacy > saved) {
		savePrefs({ inbox_seen: Math.round(legacy) }).catch(() => undefined)
		return legacy
	}
	return saved
}

interface Data { forms: OpenForm[], invites: Invitation[], calls: Room[], chats: Room[], notices: Notice[], news: WidgetItem[] }
/**
 *
 * @param on
 * @param p
 */
function safe<T>(on: boolean, p: () => Promise<T[]>): Promise<T[]> {
	return on ? p().catch(() => []) : Promise.resolve([])
}

const { data, loading, error, reload } = useLoader<Data>(async () => {
	forget('rooms')
	const [forms, invites, rms, notices, news] = await Promise.all([
		safe(hasApp('forms'), openForms),
		safe(hasApp('calendar'), invitations),
		safe(hasApp('spreed'), rooms),
		safe(hasApp('notifications'), list),
		safe(hasApp('activity'), () => widgetItems('activity', 6)),
	])
	const calls = rms.filter((r) => r.hasCall).slice(0, 2)
	const chats = rms.filter((r) => !r.hasCall && (r.mention || (r.oneToOne && r.unread > 0))).slice(0, 3)
	// Talk's own notifications duplicate the unread chats shown above
	return { forms, invites: invites.slice(0, 3), calls, chats, notices: notices.filter((x) => !(chats.length && x.app === 'spreed')), news }
}, 60 * 1000, 'inbox')

const hidden = ref(initialHidden())
const gone = ref(new Set<string>())
const busy = ref(new Set<string>())
const failed = ref<string | null>(null)
const seen = ref(initialSeen())

const forms = computed(() => (data.value?.forms ?? []).filter((f) => !hidden.value['form:' + f.hash] && !gone.value.has('form:' + f.hash)))
const invites = computed(() => (data.value?.invites ?? []).filter((i) => !hidden.value['inv:' + i.href] && !gone.value.has('inv:' + i.href)))
const chats = computed(() => (data.value?.chats ?? []).filter((c) => !gone.value.has('chat:' + c.token)))
const notices = computed(() => (data.value?.notices ?? []).filter((x) => !gone.value.has('n:' + x.id)))
const calls = computed(() => data.value?.calls ?? [])
const total = computed(() => calls.value.length + forms.value.length + invites.value.length + chats.value.length + notices.value.length)
const room = computed(() => Math.max(0, LIMIT - calls.value.length - forms.value.length - invites.value.length - chats.value.length))
const news = computed(() => (data.value?.news ?? []).filter((a) => a.since > seen.value))
const nothing = computed(() => !total.value)

const day = (d: Date) => d.toLocaleDateString(locale(), { day: 'numeric', month: 'short' })
const hm = (d: Date) => d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })
const when = (d: Date | null) => (d ? d.toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '')

/**
 * Runs an answer and removes the row when it worked.
 *
 * @param key row key
 * @param fn the answer
 */
async function withBusy(key: string, fn: () => Promise<unknown>) {
	busy.value = new Set([...busy.value, key])
	failed.value = null
	try {
		await fn()
		gone.value = new Set([...gone.value, key])
		// what is remembered for the next visit must not bring it back
		reload()
	} catch {
		failed.value = key
	} finally {
		const next = new Set(busy.value)
		next.delete(key)
		busy.value = next
	}
}
/**
 * Hides a row for the person (forms and invitations Nextcloud cannot dismiss); entries older than 60 days are forgotten.
 *
 * @param key row key
 */
function hide(key: string) {
	const list = toList({ ...hidden.value, [key]: Date.now() })
	hidden.value = Object.fromEntries(list.map((h) => [h.k, h.at]))
	savePrefs({ inbox_hidden: list }).catch(() => undefined)
}
/**
 * Runs a notification's own action.
 *
 * @param x notification
 * @param a action
 */
function act(x: Notice, a: Action) {
	return withBusy('n:' + x.id, async () => {
		await run(a)
		await dismiss(x.id).catch(() => undefined)
	})
}
/** New activity counts as seen. */
function markSeen() {
	const top = Math.max(seen.value, ...(data.value?.news ?? []).map((a) => a.since))
	seen.value = top
	savePrefs({ inbox_seen: Math.round(top) }).catch(() => undefined)
}
</script>

<template>
	<WidgetHead :count="total ? String(total) : ''" />
	<WidgetBody :loading="loading" :error="error" @retry="reload">
		<ul v-if="!nothing" class="nxe-list">
			<ItemRow
				v-for="c in calls"
				:key="'call' + c.token"
				:title="t('Call: {name}', { name: c.name })"
				:sub="t('running now')"
				:href="c.href">
				<template #icon>
					<Video :size="18" aria-hidden="true" />
				</template>
				<template #action>
					<a class="nxe-btn" :href="c.href">{{ t('Join') }}</a>
				</template>
			</ItemRow>
			<ItemRow
				v-for="f in forms"
				:key="'form' + f.hash"
				:title="f.title || t('Form')"
				:sub="[f.owner ? t('Form by {name}', { name: f.owner }) : t('Form'), f.expires ? t('until {date}', { date: day(f.expires) }) : ''].filter(Boolean).join(' · ')"
				:href="f.href"
				:dismissLabel="t('Hide')"
				@dismiss="hide('form:' + f.hash)">
				<template #icon>
					<ClipboardList :size="18" aria-hidden="true" />
				</template>
				<template #action>
					<a class="nxe-btn2" :href="f.href">{{ t('Fill in') }}</a>
				</template>
			</ItemRow>
			<ItemRow
				v-for="i in invites"
				:key="'inv' + i.href"
				:title="i.title"
				:sub="[t('Invitation from {name}', { name: i.from }), i.start ? day(i.start) + (i.allDay ? '' : ' ' + hm(i.start)) : ''].filter(Boolean).join(' · ')"
				:href="generateUrl('/apps/calendar/')"
				:busy="busy.has('inv:' + i.href)"
				:class="{ 'is-error': failed === 'inv:' + i.href }"
				:dismissLabel="t('Hide')"
				@dismiss="hide('inv:' + i.href)">
				<template #icon>
					<CalendarCheck :size="18" aria-hidden="true" />
				</template>
				<template #action>
					<button
						type="button"
						class="nxe-btn2"
						:disabled="busy.has('inv:' + i.href)"
						@click="withBusy('inv:' + i.href, () => accept(i))">
						{{ t('Accept') }}
					</button>
				</template>
			</ItemRow>
			<ItemRow
				v-for="c in chats"
				:key="'chat' + c.token"
				:title="c.name"
				:sub="c.last ? (c.last.actor ? c.last.actor + ': ' : '') + c.last.text : n('%n unread message', '%n unread messages', c.unread)"
				:href="c.href"
				:busy="busy.has('chat:' + c.token)"
				:dismissLabel="t('Mark as read')"
				@dismiss="withBusy('chat:' + c.token, () => markRead(c))">
				<template #icon>
					<MessageCircle :size="18" aria-hidden="true" />
				</template>
				<template #action>
					<a class="nxe-btn2" :href="c.href">{{ t('Reply') }}</a>
				</template>
			</ItemRow>
			<ItemRow
				v-for="x in notices.slice(0, room)"
				:key="'n' + x.id"
				:title="x.title"
				:sub="[x.message, when(x.time)].filter(Boolean).join(' · ')"
				:href="x.link"
				:img="x.icon"
				:busy="busy.has('n:' + x.id)"
				:class="{ 'is-error': failed === 'n:' + x.id }"
				:dismissLabel="t('Dismiss')"
				@dismiss="withBusy('n:' + x.id, () => dismiss(x.id))">
				<template #icon>
					<Bell :size="18" aria-hidden="true" />
				</template>
				<template v-if="x.actions.length" #action>
					<button
						v-for="a in x.actions"
						:key="a.label"
						type="button"
						:class="a.primary ? 'nxe-btn' : 'nxe-btn2'"
						:disabled="busy.has('n:' + x.id)"
						@click="act(x, a)">
						{{ a.label }}
					</button>
				</template>
			</ItemRow>
		</ul>
		<p v-else class="nxe-quiet">
			{{ t('Nothing is waiting for you') }}
		</p>
		<template #footer>
			<p v-if="notices.length > room" class="nxe-hint">
				{{ n('%n more notification', '%n more notifications', notices.length - room) }}
			</p>
			<div v-if="news.length" class="nxe-foot">
				<a :href="generateUrl('/apps/activity/')" @click="markSeen">
					<span class="nxe-foot__dot" aria-hidden="true" />
					<span>{{ news.length > 1 ? t('Also: {first} and {n} more', { first: news[0]!.title.replace(/^@/, ''), n: news.length - 1 }) : t('Also: {first}', { first: news[0]!.title.replace(/^@/, '') }) }}</span>
				</a>
				<button
					type="button"
					class="nxe-item__x"
					:aria-label="t('Mark news as seen')"
					:title="t('Mark as seen')"
					@click="markSeen">
					<X :size="16" aria-hidden="true" />
				</button>
			</div>
		</template>
	</WidgetBody>
</template>
