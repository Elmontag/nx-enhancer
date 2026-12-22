<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { Component } from 'vue'
import type { NextEvent, Sky, Weather } from './facts'
import type { HeroItem } from './HeroMenu.vue'
import type { FocusState } from './tools'

import { generateUrl } from '@nextcloud/router'
import { BellOff, CalendarDays, Cloud, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Ellipsis, Image, MapPin, Moon, Search, Settings, SlidersHorizontal, Smile, Sun, Timer, Upload } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import HeroMenu from './HeroMenu.vue'
import PlaceDialog from './PlaceDialog.vue'
import { nextEvent, weather } from './facts'
import { focusState, openStatusDialog, setDnd, setFocus, upload } from './tools'
import { locale, n, t } from '@/shared/l10n'
import { recall, remember } from '@/shared/remember'
import { isExternal } from '@/shared/url'

const props = defineProps<{
	firstName: string
	isAdmin: boolean
	adminCount: number
	adminHints: number
	palette: boolean
	apps: Record<string, boolean>
	canBackground: boolean
}>()
const emit = defineEmits<{ (e: 'palette'): void, (e: 'layout'): void, (e: 'tab', tab: 'start' | 'admin'): void }>()

const tab = ref<'start' | 'admin'>(window.location.hash === '#administration' ? 'admin' : 'start')
// the page stays open for hours: greeting, date and "in 40 min" follow the clock
const now = ref(new Date())
const greeting = computed(() => {
	const hour = now.value.getHours()
	const g = hour >= 5 && hour < 11 ? t('Good morning') : hour >= 11 && hour < 17 ? t('Good afternoon') : t('Good evening')
	return props.firstName ? g + ', ' + props.firstName : g
})
const date = computed(() => now.value.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' }))
const hm = (d: Date) => d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })
const shortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : t('Ctrl K')

// Weather and the next event; a source that fails keeps what was shown before
const SKY: Record<Sky, Component> = { sun: Sun, moon: Moon, 'cloud-sun': CloudSun, cloud: Cloud, fog: CloudFog, rain: CloudRain, snow: CloudSnow, storm: CloudLightning }
const sky = ref(props.apps.weather_status ? recall<Weather>('weather') : null)
const next = ref(props.apps.calendar ? recall<NextEvent>('next') : null)
const place = ref<InstanceType<typeof PlaceDialog> | null>(null)
/** Loads the weather if the app is there. */
function loadWeather() {
	if (props.apps.weather_status) {
		weather().then((w) => { remember('weather', sky.value = w) }).catch(() => undefined)
	}
}
/** Loads the next event if the Calendar app is there. */
function loadNext() {
	if (props.apps.calendar) {
		nextEvent().then((e) => { remember('next', next.value = e) }).catch(() => undefined)
	}
}
const nextText = computed(() => {
	const e = next.value
	if (!e || e.end <= now.value) {
		return ''
	}
	const min = Math.round((+e.start - +now.value) / 60_000)
	if (min <= 0) {
		return t('{title} is running', { title: e.title })
	}
	return min < 60
		? n('{title} in %n min', '{title} in %n min', min, { title: e.title })
		: t('{title} at {time}', { title: e.title, time: hm(e.start) })
})
// close to the start the link leads right into the meeting
const joinable = computed(() => !!next.value?.join && +next.value.start - +now.value < 15 * 60_000)
const nextHref = computed(() => joinable.value ? next.value!.join! : generateUrl('/apps/calendar/timeGridDay/now'))

let minute: ReturnType<typeof setInterval> | undefined
let ticks = 0
onMounted(() => {
	loadWeather()
	loadNext()
	minute = setInterval(() => {
		now.value = new Date()
		if (document.hidden || ++ticks % 5) {
			return
		}
		loadNext()
		if (ticks % 30 === 0) {
			loadWeather()
		}
	}, 60_000)
})
onBeforeUnmount(() => clearInterval(minute))

/**
 * Switches between the everyday cards and the administration cards.
 *
 * @param next tab to show
 */
function select(next: 'start' | 'admin') {
	tab.value = next
	history.replaceState(history.state, '', next === 'admin' ? '#administration' : window.location.pathname + window.location.search)
	emit('tab', next)
}
/**
 * Arrow keys move between the two tabs.
 *
 * @param e key event
 */
function tabKey(e: KeyboardEvent) {
	if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
		e.preventDefault()
		select(tab.value === 'admin' ? 'start' : 'admin')
		;(e.currentTarget as HTMLElement).parentElement?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus()
	}
}
emit('tab', tab.value)

// Upload: button or files dropped on the header, into the home folder
const file = ref<HTMLInputElement | null>(null)
const status = ref<{ text: string, href?: string } | null>(null)
const dropping = ref(false)
/**
 * Uploads and reports progress in the status line.
 *
 * @param list files to upload
 */
async function send(list: File[]) {
	if (!list.length) {
		return
	}
	status.value = { text: n('Uploading %n file …', 'Uploading %n files …', list.length) }
	const r = await upload(list, (done) => { status.value = { text: t('Uploaded {done} of {all}', { done, all: list.length }) } })
	status.value = {
		text: n('%n file uploaded', '%n files uploaded', r.done) + (r.failed ? ', ' + n('%n failed', '%n failed', r.failed) : ''),
		href: generateUrl('/apps/files/'),
	}
}
/** Files chosen in the file picker. */
function picked() {
	send([...(file.value?.files ?? [])])
	if (file.value) {
		file.value.value = ''
	}
}
const hasFiles = (e: DragEvent) => [...(e.dataTransfer?.types ?? [])].includes('Files')
/**
 * Files dragged over the header.
 *
 * @param e drag event
 */
function over(e: DragEvent) {
	if (hasFiles(e)) {
		e.preventDefault()
		dropping.value = true
	}
}
/**
 * Files dropped on the header.
 *
 * @param e drop event
 */
function drop(e: DragEvent) {
	dropping.value = false
	if (e.dataTransfer?.files.length) {
		e.preventDefault()
		send([...e.dataTransfer.files])
	}
}

// Status: what others see, an hour of focus that ends by itself, do not disturb
const focus = ref(props.apps.user_status ? recall<FocusState>('status') : null)
watch(focus, (s) => remember('status', s))
const busy = ref(false)
/** Reads the status; without an answer the button stays away. */
function loadStatus() {
	if (props.apps.user_status) {
		focusState().then((s) => { focus.value = s }).catch(() => { focus.value = null })
	}
}
onMounted(loadStatus)
const STATUS: Record<string, () => string> = { online: () => t('Online'), away: () => t('Away'), busy: () => t('Busy'), dnd: () => t('Do not disturb'), invisible: () => t('Invisible'), offline: () => t('Offline') }
const statusLabel = computed(() => focus.value?.until ? t('Focus until {time}', { time: hm(focus.value.until) }) : (STATUS[focus.value?.status ?? ''] ?? STATUS.online!)())
const statusItems = computed<HeroItem[]>(() => [
	{ key: 'set', label: t('Set status'), icon: Smile },
	{ key: 'focus', label: focus.value?.until ? t('End focus') : t('Focus for 1 hour'), icon: Timer },
	{ key: 'dnd', label: t('Do not disturb'), icon: BellOff, checked: focus.value?.status === 'dnd' && !focus.value.until },
])
/**
 * Runs an entry of the status menu.
 *
 * @param key entry
 */
async function pickStatus(key: string) {
	if (key === 'set') {
		openStatusDialog(loadStatus)
		return
	}
	if (!focus.value || busy.value) {
		return
	}
	busy.value = true
	try {
		focus.value = key === 'focus'
			? await setFocus(!focus.value.until, (until) => t('Focusing until {time}', { time: hm(until) }))
			: await setDnd(focus.value.status !== 'dnd' || !!focus.value.until)
	} catch {
		status.value = { text: t('The status could not be changed.') }
	} finally {
		busy.value = false
	}
}

const moreItems = computed<HeroItem[]>(() => [
	{ key: 'layout', label: t('Customize widgets'), icon: SlidersHorizontal },
	...(props.canBackground ? [{ key: 'background', label: t('Choose background'), icon: Image, href: generateUrl('/settings/user/theming') }] : []),
	...(props.apps.weather_status ? [{ key: 'place', label: t('Place for the weather'), icon: MapPin }] : []),
	{ key: 'settings', label: t('Settings'), icon: Settings, href: generateUrl('/settings/user/theming') + '#nxenhancer-personal' },
])
/**
 * Runs an entry of the "more" menu; links work by themselves.
 *
 * @param key entry
 */
function pickMore(key: string) {
	if (key === 'layout') {
		emit('layout')
	} else if (key === 'place') {
		place.value?.open()
	}
}
</script>

<template>
	<header
		class="nxe-hero"
		:class="{ 'is-drop': dropping, 'has-tabs': isAdmin && adminCount > 0 }"
		@dragover="over"
		@dragleave="dropping = false"
		@drop="drop">
		<div class="nxe-hero__top">
			<div class="nxe-hero__text">
				<h1 class="nxe-hero__title">
					{{ greeting }}
				</h1>
				<p class="nxe-hero__facts">
					<span>{{ date }}</span>
					<span v-if="sky" class="nxe-hero__weather">
						<component :is="SKY[sky.sky]" :size="18" aria-hidden="true" />
						{{ t('{n} °C, {sky}', { n: sky.degrees, sky: sky.text }) }}
					</span>
					<a
						v-if="nextText"
						class="nxe-hero__next"
						:href="nextHref"
						:target="joinable && isExternal(nextHref) ? '_blank' : undefined"
						:rel="joinable && isExternal(nextHref) ? 'noopener noreferrer' : undefined">
						<CalendarDays :size="18" aria-hidden="true" />
						<span>{{ nextText }}</span>
						<b v-if="joinable">{{ t('Join') }}</b>
					</a>
				</p>
			</div>
			<div class="nxe-hero__tools">
				<button
					v-if="palette"
					type="button"
					class="nxe-chip nxe-chip--sq nxe-hero__search"
					:aria-label="t('Search files, events, chats')"
					:title="t('Search files, events, chats') + ' (' + shortcut + ')'"
					@click="emit('palette')">
					<Search :size="18" aria-hidden="true" />
				</button>
				<button type="button" class="nxe-chip nxe-hero__upload" @click="file?.click()">
					<Upload :size="18" aria-hidden="true" />
					{{ t('Upload') }}
				</button>
				<HeroMenu
					v-if="focus"
					class="nxe-hero__state"
					:label="t('Status: {status}', { status: statusLabel })"
					:items="statusItems"
					@pick="pickStatus">
					<span class="nxe-state" :data-status="focus.status" aria-hidden="true" />
					<span class="nxe-chip__l">{{ statusLabel }}</span>
				</HeroMenu>
				<HeroMenu
					class="nxe-hero__more"
					square
					:label="t('More')"
					:items="moreItems"
					@pick="pickMore">
					<Ellipsis :size="18" aria-hidden="true" />
				</HeroMenu>
				<input
					ref="file"
					type="file"
					multiple
					hidden
					@change="picked">
			</div>
		</div>
		<p class="nxe-hero__status" aria-live="polite">
			<template v-if="status">
				{{ status.text }}<template v-if="status.href">
					· <a :href="status.href">{{ t('View in Files') }}</a>
				</template>
			</template>
		</p>
		<div
			v-if="isAdmin && adminCount > 0"
			class="nxe-tabs"
			role="tablist"
			:aria-label="t('Area of the start page')">
			<button
				type="button"
				role="tab"
				:aria-selected="tab === 'start'"
				:tabindex="tab === 'start' ? 0 : -1"
				aria-controls="app-dashboard"
				@keydown="tabKey"
				@click="select('start')">
				{{ t('Start') }}
			</button>
			<button
				type="button"
				role="tab"
				:aria-selected="tab === 'admin'"
				:tabindex="tab === 'admin' ? 0 : -1"
				aria-controls="app-dashboard"
				@keydown="tabKey"
				@click="select('admin')">
				{{ t('Administration') }}
				<span v-if="adminHints" class="nxe-tabs__n">{{ adminHints }}<span class="hidden-visually"> {{ n('note', 'notes', adminHints) }}</span></span>
			</button>
		</div>
		<PlaceDialog v-if="apps.weather_status" ref="place" @saved="loadWeather" />
	</header>
</template>
