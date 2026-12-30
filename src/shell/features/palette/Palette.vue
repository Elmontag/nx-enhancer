<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { AppsStore } from '../../apps'
import type { RailApp } from '../../state'
import type { ShortcutStore } from '../shortcuts/store'
import type { Action } from './actions'
import type { Group } from './search'
import type { RecentPage } from '@/shared/types'

import { generateUrl } from '@nextcloud/router'
import { FileText, Laptop, Monitor, Pin, Search, Smartphone, Tablet } from 'lucide-vue-next'
import { computed, nextTick, ref } from 'vue'
import AppIcon from '../../components/AppIcon.vue'
import ShortcutIcon from '../shortcuts/ShortcutIcon.vue'
import { loadRecent, trimmedPath } from '../continuity/recent'
import { routeTo } from '../media/navigate'
import { currentPage } from '../shortcuts/store'
import { createActions, matchAction, standardActions } from './actions'
import { settingsCommands } from './commands'
import { startDrag } from './drag'
import { search } from './search'
import { t } from '@/shared/l10n'
import { locale } from '@/shared/l10n'

const props = defineProps<{
	store: AppsStore
	lineIcons: boolean
	providers: string[]
	isAdmin: boolean
	shortcuts?: ShortcutStore | null
	actions?: boolean
	enabledApps?: Record<string, boolean>
	recent?: RecentPage[] | null
}>()

const dlg = ref<HTMLDialogElement | null>(null)
const input = ref<HTMLInputElement | null>(null)
const body = ref<HTMLElement | null>(null)
const term = ref('')
const groups = ref<Group[]>([])
const searching = ref(false)
const status = ref('')
const touch = matchMedia('(pointer: coarse)').matches
const commands = settingsCommands()
let timer: ReturnType<typeof setTimeout> | undefined
let ctrl: AbortController | null = null
let blockClick = false

const q = computed(() => term.value.trim().toLowerCase())
const matches = (s: string) => !q.value || s.toLowerCase().includes(q.value)
// Actions: "create …" for typed text, plus status, appearance and shortcuts
const createHits = ref<Action[]>([])
const actionHits = computed(() => {
	if (!props.actions || !q.value) {
		return []
	}
	return standardActions({ text: term.value, enabled: props.enabledApps ?? {}, shortcuts: props.shortcuts ?? null }).filter((a) => matchAction(a, q.value))
})
const busyAction = ref('')
const result = ref<{ message: string, href?: string, error?: boolean } | null>(null)
/**
 *
 * @param a
 */
async function runAction(a: Action) {
	busyAction.value = a.id
	result.value = null
	try {
		const r = await a.run()
		if (r?.reload) {
			window.location.reload()
			return
		}
		result.value = r ? { message: r.message, href: r.href } : null
		status.value = r?.message ?? ''
		term.value = ''
		createHits.value = []
		groups.value = []
	} catch {
		result.value = { message: t('That did not work. Please try again.'), error: true }
	} finally {
		busyAction.value = ''
	}
}

// Shortcuts (own and shared) and recently opened pages from all devices
const shortcutHits = computed(() => (props.shortcuts?.all.value ?? []).filter((x) => matches(x.title)))
const recentPages = ref<RecentPage[]>([])
const abs = (p: string) => new URL(p, window.location.href).href
const DEVICE = { phone: Smartphone, tablet: Tablet, desktop: Monitor, laptop: Laptop } as const
const recentHits = computed(() => {
	if (q.value || !props.recent) {
		return []
	}
	const here = trimmedPath(currentPage())
	return recentPages.value.filter((r) => r.path !== here).slice(0, 5)
})
/**
 *
 * @param ts
 */
function ago(ts: number) {
	const min = Math.round((Date.now() / 1000 - ts) / 60)
	const rtf = new Intl.RelativeTimeFormat(locale(), { numeric: 'auto' })
	return min < 60 ? rtf.format(-Math.max(min, 0), 'minute') : min < 1440 ? rtf.format(-Math.round(min / 60), 'hour') : rtf.format(-Math.round(min / 1440), 'day')
}

const appGroups = computed(() => q.value
	? [{ id: 'match', name: t('Apps'), apps: props.store.state.apps.filter((a) => matches(a.name)) }]
	: [
			{ id: 'pinned', name: t('In the rail'), apps: props.store.pinnedApps.value },
			{ id: 'more', name: t('More apps'), apps: props.store.otherApps.value },
		])
const commandHits = computed(() => (q.value ? commands.filter((c) => matches(c.name)) : []))

/**
 *
 */
function open() {
	term.value = ''
	groups.value = []
	status.value = ''
	result.value = null
	createHits.value = []
	if (props.recent) {
		recentPages.value = props.recent
		loadRecent().then((list) => { recentPages.value = list }).catch(() => undefined)
	}
	if (!dlg.value?.open) {
		dlg.value?.showModal()
	}
	nextTick(() => input.value?.focus())
}
/**
 *
 */
function close() {
	dlg.value?.close()
}

/**
 *
 */
function onInput() {
	clearTimeout(timer)
	ctrl?.abort()
	groups.value = []
	result.value = null
	if (props.actions) {
		const text = term.value
		createActions({ text, enabled: props.enabledApps ?? {}, shortcuts: props.shortcuts ?? null }).then((list) => {
			if (term.value === text) {
				createHits.value = list
			}
		}).catch(() => { createHits.value = [] })
	}
	if (term.value.trim().length < 2) {
		searching.value = false
		status.value = ''
		return
	}
	timer = setTimeout(runSearch, 250)
}

/**
 *
 */
async function runSearch() {
	const my = new AbortController()
	ctrl = my
	searching.value = true
	status.value = t('Searching …')
	try {
		await search(term.value.trim(), props.providers, my.signal, (g) => {
			if (!my.signal.aborted) {
				groups.value = [...groups.value, g]
			}
		})
	} catch {
		// providers could not be loaded; apps and commands still work
	}
	if (!my.signal.aborted) {
		searching.value = false
		const count = groups.value.reduce((s, g) => s + g.hits.length, 0)
		status.value = count ? t('{count} results', { count }) : t('No results')
	}
}

/**
 *
 */
function items(): HTMLElement[] {
	return [...(body.value?.querySelectorAll<HTMLElement>('.nxe-hit') ?? [])]
}
/**
 *
 * @param e
 */
function onInputKey(e: KeyboardEvent) {
	const list = items()
	if (e.key === 'ArrowDown' && list.length) {
		e.preventDefault()
		list[0]?.focus()
	} else if (e.key === 'Enter' && list.length) {
		e.preventDefault()
		list[0]?.click()
	}
}
/**
 *
 * @param e
 */
function onBodyKey(e: KeyboardEvent) {
	const list = items()
	const cur = document.activeElement as HTMLElement
	const i = list.indexOf(cur)
	if (i < 0) {
		return
	}
	if (e.altKey && cur.dataset.app && props.store.isPinned(cur.dataset.app)) {
		const d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key]
		if (d) {
			e.preventDefault()
			const id = cur.dataset.app
			props.store.move(id, props.store.state.pinned.indexOf(id) + d)
			refocus(id)
			return
		}
	}
	const grid = cur.closest('.nxe-pal__grid')
	const cols = grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').length : 1
	const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: grid ? cols : 1, ArrowUp: grid ? -cols : -1 }[e.key]
	if (step) {
		e.preventDefault()
		const next = i + step
		if (next < 0) {
			input.value?.focus()
		} else {
			list[Math.min(next, list.length - 1)]?.focus()
		}
	}
}
/**
 *
 * @param id
 */
function refocus(id: string) {
	nextTick(() => body.value?.querySelector<HTMLElement>(`.nxe-tile[data-app="${CSS.escape(id)}"]`)?.focus())
}

/**
 *
 * @param app
 */
function togglePin(app: RailApp) {
	props.store.toggle(app.id)
	refocus(app.id)
}

/**
 *
 * @param e
 * @param app
 */
function onTileClick(e: MouseEvent, app: RailApp) {
	if (blockClick) {
		e.preventDefault()
		return
	}
	if (routeTo(app.href, app.id, e)) {
		e.preventDefault()
		close()
	}
}
/**
 *
 * @param e
 * @param href
 */
function onHitClick(e: MouseEvent, href: string) {
	if (routeTo(href, null, e)) {
		e.preventDefault()
		close()
	}
}

/**
 *
 * @param e
 * @param app
 */
function onPointerDown(e: PointerEvent, app: RailApp) {
	if ((e.pointerType === 'mouse' && e.button !== 0) || q.value) {
		return
	}
	const d = startDrag(e, e.currentTarget as HTMLElement, {
		pinGrid: () => body.value?.querySelector('.nxe-pal__grid[data-group="pinned"]') ?? null,
		layer: () => dlg.value,
		onLongPress: () => togglePin(app),
		onDrop: (target) => {
			if (target.unpin) {
				props.store.unpin(app.id)
			} else if (props.store.isPinned(app.id)) {
				const from = props.store.state.pinned.indexOf(app.id)
				props.store.move(app.id, from < target.index ? target.index - 1 : target.index)
			} else {
				props.store.pin(app.id, target.index)
			}
			refocus(app.id)
		},
	})
	const stop = () => {
		if (d.wasDrag()) {
			blockClick = true
			setTimeout(() => { blockClick = false }, 60)
		}
		document.removeEventListener('pointerup', stop, true)
	}
	document.addEventListener('pointerup', stop, true)
}

/**
 *
 * @param app
 */
function tileTitle(app: RailApp): string {
	if (props.store.isPinned(app.id)) {
		return touch ? t('In the rail. Hold and drag to sort, hold to remove.') : t('In the rail. Drag to sort, right-click to remove, Alt+Arrow to move.')
	}
	return touch ? t('Hold to pin to the rail') : t('Drag into the rail or right-click to pin')
}

defineExpose({ open, close })
</script>

<template>
	<dialog
		id="nxe-palette"
		ref="dlg"
		class="nxe-pal"
		:aria-label="t('Apps and search')"
		@click.self="close"
		@keydown.esc.stop="close"
		@close="ctrl?.abort()">
		<div class="nxe-pal__bar">
			<Search :size="20" aria-hidden="true" />
			<input
				ref="input"
				v-model="term"
				type="search"
				class="nxe-pal__input"
				:placeholder="t('Search apps, files, events, contacts …')"
				:aria-label="t('Search')"
				autocomplete="off"
				spellcheck="false"
				@input="onInput"
				@keydown="onInputKey">
			<kbd>Esc</kbd>
		</div>
		<div ref="body" class="nxe-pal__body" @keydown="onBodyKey">
			<p
				v-if="result"
				class="nxe-pal__result"
				:class="{ 'is-error': result.error }"
				role="status">
				{{ result.message }}
				<a v-if="result.href" :href="result.href">{{ t('Open') }}</a>
			</p>
			<section v-if="recentHits.length" :aria-label="t('Continue where you left off')">
				<h2 class="nxe-pal__h">
					{{ t('Continue where you left off') }}
				</h2>
				<a
					v-for="r in recentHits"
					:key="r.path"
					class="nxe-hit nxe-row"
					:href="r.path"
					@click="onHitClick($event, abs(r.path))">
					<span class="nxe-row__icon"><component :is="DEVICE[r.device] ?? Monitor" :size="20" aria-hidden="true" /></span>
					<span class="nxe-row__title">{{ r.title }}</span>
					<span class="nxe-row__meta">{{ ago(r.t) }}</span>
				</a>
			</section>
			<section v-if="shortcutHits.length" :aria-label="t('Shortcuts')">
				<h2 class="nxe-pal__h">
					{{ t('Shortcuts') }}
				</h2>
				<a
					v-for="sc in shortcutHits"
					:key="sc.id"
					class="nxe-hit nxe-row"
					:href="sc.url"
					:target="shortcuts!.external(sc) ? '_blank' : undefined"
					:rel="shortcuts!.external(sc) ? 'noopener noreferrer' : undefined"
					@click="shortcuts!.external(sc) || onHitClick($event, abs(sc.url))">
					<span class="nxe-row__icon"><ShortcutIcon :shortcut="sc" /></span>
					<span class="nxe-row__title">{{ sc.title }}</span>
					<span v-if="sc.shared" class="nxe-row__meta">{{ t('shared') }}</span>
				</a>
			</section>
			<template v-for="g in appGroups" :key="g.id">
				<section v-if="g.apps.length" :aria-label="g.name">
					<h2 class="nxe-pal__h">
						{{ g.name }}
						<span v-if="g.id === 'pinned'" class="nxe-pal__count">{{ store.state.pinned.length }} / {{ store.max }}</span>
					</h2>
					<div class="nxe-pal__grid" :data-group="g.id">
						<a
							v-for="app in g.apps"
							:key="app.id"
							class="nxe-hit nxe-tile"
							:class="{ 'is-active': app.id === store.state.active }"
							:href="app.href"
							:data-app="app.id"
							draggable="false"
							:title="tileTitle(app)"
							@click="onTileClick($event, app)"
							@contextmenu.prevent="togglePin(app)"
							@pointerdown="onPointerDown($event, app)">
							<span class="nxe-tile__box">
								<AppIcon :app="app" :line="lineIcons" :size="22" />
								<span v-if="store.isPinned(app.id)" class="nxe-tile__pin" :aria-label="t('in the rail')"><Pin :size="12" aria-hidden="true" /></span>
							</span>
							<span class="nxe-tile__label">
								<span v-if="store.isFresh(app.id)" class="nxe-dot nxe-dot--inline" :aria-label="t('new')" />
								{{ app.name }}
							</span>
						</a>
					</div>
				</section>
			</template>
			<section v-if="actionHits.length" :aria-label="t('Actions')">
				<h2 class="nxe-pal__h">
					{{ t('Actions') }}
				</h2>
				<button
					v-for="a in actionHits"
					:key="a.id"
					type="button"
					class="nxe-hit nxe-row"
					:disabled="!!busyAction"
					:aria-busy="busyAction === a.id"
					@click="runAction(a)">
					<span class="nxe-row__icon"><component :is="a.icon" :size="20" aria-hidden="true" /></span>
					<span class="nxe-row__title">{{ a.label }}</span>
					<span v-if="a.hint" class="nxe-row__meta">{{ a.hint }}</span>
				</button>
			</section>
			<section v-if="commandHits.length" :aria-label="t('Settings')">
				<h2 class="nxe-pal__h">
					{{ t('Settings') }}
				</h2>
				<a
					v-for="c in commandHits"
					:key="c.id"
					class="nxe-hit nxe-row"
					:href="c.href"
					@click="onHitClick($event, c.href)">
					<span class="nxe-row__icon"><span class="nxe-icon nxe-icon--mask" :style="{ '--nxe-icon': c.iconCss ?? 'none' }" aria-hidden="true" /></span>
					<span class="nxe-row__title">{{ c.name }}</span>
				</a>
			</section>
			<section v-if="createHits.length" :aria-label="t('Create')">
				<h2 class="nxe-pal__h">
					{{ t('Create') }}
				</h2>
				<button
					v-for="a in createHits"
					:key="a.id"
					type="button"
					class="nxe-hit nxe-row"
					:disabled="!!busyAction"
					:aria-busy="busyAction === a.id"
					@click="runAction(a)">
					<span class="nxe-row__icon"><component :is="a.icon" :size="20" aria-hidden="true" /></span>
					<span class="nxe-row__title">{{ a.label }}</span>
					<span v-if="a.hint" class="nxe-row__meta">{{ a.hint }}</span>
				</button>
			</section>
			<section v-for="g in groups" :key="g.id" :aria-label="g.name">
				<h2 class="nxe-pal__h">
					{{ g.name }}
				</h2>
				<a
					v-for="(h, i) in g.hits"
					:key="i"
					class="nxe-hit nxe-row"
					:href="h.href"
					:target="h.external ? '_blank' : undefined"
					:rel="h.external ? 'noopener noreferrer' : undefined"
					@click="h.external || onHitClick($event, h.href)">
					<span class="nxe-row__icon">
						<img
							v-if="h.thumb"
							:src="h.thumb"
							alt=""
							loading="lazy"
							referrerpolicy="same-origin">
						<FileText v-else :size="20" aria-hidden="true" />
					</span>
					<span class="nxe-row__title">{{ h.title }}</span>
					<span class="nxe-row__meta">{{ h.sub }}</span>
				</a>
			</section>
			<p class="nxe-pal__status" role="status" aria-live="polite">
				{{ status }}
			</p>
		</div>
		<div class="nxe-pal__foot">
			<span><span class="nxe-dot nxe-dot--inline" aria-hidden="true" />{{ t('newly installed') }}</span>
			<span><Pin :size="14" aria-hidden="true" />{{ touch ? t('in the rail · hold and drag to sort') : t('in the rail · drag to sort, right-click to pin') }}</span>
			<span class="nxe-pal__grow" />
			<a v-if="isAdmin" :href="generateUrl('/settings/apps')">{{ t('Manage apps') }}</a>
		</div>
	</dialog>
</template>
