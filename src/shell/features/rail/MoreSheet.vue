<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { AppsStore } from '../../apps'
import type { RailApp } from '../../state'
import type { ShortcutStore } from '../shortcuts/store'
import type { Bar } from './bar'
import type { Shortcut } from '@/shared/types'

import { Bell, Contact, Download, PanelBottomClose, PanelLeftClose, Search, X } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import AppIcon from '../../components/AppIcon.vue'
import ShortcutIcon from '../shortcuts/ShortcutIcon.vue'
import { routeTo } from '../media/navigate'
import { media } from '../media/store'
import { dismissInstall, install, installNow } from './install'
import { notifications } from './notifications'
import { t } from '@/shared/l10n'

/**
 * Everything that has no place of its own in the bar of phones and tablets: all apps, search,
 * shortcuts, notifications, contacts and the account. Notifications, contacts and the account
 * are Nextcloud's own menus; this sheet opens them instead of copying them. In apps that fill
 * the frame (editors) it can also fold the bar away.
 */
const props = defineProps<{ store: AppsStore, bar: Bar, lineIcons: boolean, shortcuts?: ShortcutStore | null, user: { name: string, initials: string } }>()
const emit = defineEmits<{ (e: 'close'): void, (e: 'palette'): void, (e: 'fold'): void }>()

const root = ref<HTMLElement | null>(null)
// what Nextcloud and other apps put into the header, looked up once the sheet opens
const has = (sel: string) => document.querySelector(`#header ${sel}`) !== null
const there = { notifications: has('#notifications'), contacts: has('#contactsmenu'), account: has('#user-menu') }
// a main area that fills the frame (features/frameFit.ts): an editor, a viewer, a map
const canFold = document.querySelector('[data-nxe-fit]') !== null
const shortcutList = computed<Shortcut[]>(() => props.shortcuts?.all.value ?? [])

/**
 * Opens an app like the bar does, then closes the sheet.
 *
 * @param e the click
 * @param app the app
 */
function openApp(e: MouseEvent, app: RailApp) {
	if (app.id === props.store.state.active && media.localPlaying) {
		e.preventDefault()
	} else if (routeTo(app.href, app.id, e)) {
		e.preventDefault()
	}
	emit('close')
}
/**
 * Opens a shortcut, then closes the sheet.
 *
 * @param e the click
 * @param sc the shortcut
 */
function openShortcut(e: MouseEvent, sc: Shortcut) {
	if (!props.shortcuts?.external(sc) && routeTo(new URL(sc.url, window.location.href).href, null, e)) {
		e.preventDefault()
	}
	emit('close')
}
/**
 * Closes the sheet and opens one of Nextcloud's header menus in its place.
 *
 * @param sel the menu in the header
 */
async function openMenu(sel: string) {
	emit('close')
	await nextTick()
	document.querySelector<HTMLElement>(`#header ${sel} :is(.header-menu__trigger, button)`)?.click()
}

/**
 * Escape closes, Tab stays inside.
 *
 * @param e key
 */
function onKey(e: KeyboardEvent) {
	if (e.key === 'Escape') {
		e.stopPropagation()
		emit('close')
		return
	}
	if (e.key !== 'Tab') {
		return
	}
	const all = [...(root.value?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])') ?? [])]
	const i = all.indexOf(document.activeElement as HTMLElement)
	if (e.shiftKey ? i <= 0 : i === all.length - 1) {
		e.preventDefault()
		all[e.shiftKey ? all.length - 1 : 0]?.focus()
	}
}
onMounted(() => {
	root.value?.querySelector<HTMLElement>('.nxe-sheet__apps a')?.focus()
	document.addEventListener('keydown', onKey, true)
})
onBeforeUnmount(() => document.removeEventListener('keydown', onKey, true))
</script>

<template>
	<div class="nxe-sheet-scrim" aria-hidden="true" @click="emit('close')" />
	<div
		id="nxe-more"
		ref="root"
		class="nxe-sheet"
		:class="'nxe-sheet--' + bar"
		role="dialog"
		aria-modal="true"
		:aria-label="t('More')">
		<div class="nxe-sheet__head">
			<button type="button" class="nxe-sheet__search" @click="emit('close'); emit('palette')">
				<Search :size="18" aria-hidden="true" />
				<span>{{ t('Search apps and content') }}</span>
			</button>
			<button
				type="button"
				class="nxe-sheet__x"
				:aria-label="t('Close')"
				@click="emit('close')">
				<X :size="20" aria-hidden="true" />
			</button>
		</div>
		<h2 class="nxe-sheet__h">
			{{ t('All apps') }}
		</h2>
		<div class="nxe-sheet__apps">
			<a
				v-for="app in store.state.apps"
				:key="app.id"
				class="nxe-sheet__app"
				:class="{ 'is-active': app.id === store.state.active }"
				:href="app.href"
				:aria-current="app.id === store.state.active ? 'page' : undefined"
				@click="openApp($event, app)">
				<span class="nxe-sheet__tile">
					<AppIcon :app="app" :line="lineIcons" />
					<span v-if="app.unread > 0" class="nxe-badge" aria-hidden="true">{{ Math.min(app.unread, 99) }}</span>
				</span>
				<span class="nxe-sheet__name">{{ app.name }}</span>
			</a>
		</div>
		<template v-if="shortcutList.length">
			<h2 class="nxe-sheet__h">
				{{ t('Shortcuts') }}
			</h2>
			<div class="nxe-sheet__rows">
				<a
					v-for="sc in shortcutList"
					:key="sc.id"
					class="nxe-sheet__row"
					:href="sc.url"
					:target="shortcuts!.external(sc) ? '_blank' : undefined"
					:rel="shortcuts!.external(sc) ? 'noopener noreferrer' : undefined"
					@click="openShortcut($event, sc)">
					<ShortcutIcon :shortcut="sc" :strokeWidth="1.6" />
					<span>{{ sc.title }}</span>
				</a>
			</div>
		</template>
		<div class="nxe-sheet__rows nxe-sheet__rows--own">
			<button
				v-if="there.notifications"
				type="button"
				class="nxe-sheet__row"
				@click="openMenu('#notifications')">
				<Bell :size="20" aria-hidden="true" />
				<span>{{ t('Notifications') }}</span>
				<span v-if="notifications.count" class="nxe-sheet__n">{{ Math.min(notifications.count, 99) }}</span>
			</button>
			<button
				v-if="there.contacts"
				type="button"
				class="nxe-sheet__row"
				@click="openMenu('#contactsmenu')">
				<Contact :size="20" aria-hidden="true" />
				<span>{{ t('Contacts') }}</span>
			</button>
			<button
				v-if="there.account"
				type="button"
				class="nxe-sheet__row"
				@click="openMenu('#user-menu')">
				<span class="nxe-sheet__avatar" aria-hidden="true">{{ user.initials }}</span>
				<span>{{ t('{name} · account and settings', { name: user.name }) }}</span>
			</button>
			<button
				v-if="canFold"
				type="button"
				class="nxe-sheet__row"
				@click="emit('fold'); emit('close')">
				<component :is="bar === 'bottom' ? PanelBottomClose : PanelLeftClose" :size="20" aria-hidden="true" />
				<span>{{ t('Hide the app bar') }}</span>
			</button>
		</div>
		<div v-if="install.way" class="nxe-sheet__install">
			<Download :size="22" aria-hidden="true" />
			<div class="nxe-sheet__install-t">
				<b>{{ t('Install as an app') }}</b>
				<span v-if="install.way === 'ios'">{{ t('In the share menu, choose “Add to Home Screen”.') }}</span>
				<span v-else>{{ t('Its own icon on your home screen, without the address bar') }}</span>
			</div>
			<button
				v-if="install.way === 'prompt'"
				type="button"
				class="nxe-sheet__go"
				@click="installNow()">
				{{ t('Install') }}
			</button>
			<button
				type="button"
				class="nxe-sheet__x"
				:aria-label="t('Do not show again')"
				@click="dismissInstall()">
				<X :size="18" aria-hidden="true" />
			</button>
		</div>
	</div>
</template>
