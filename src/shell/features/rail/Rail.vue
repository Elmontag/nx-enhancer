<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { AppsStore } from '../../apps'
import type { RailApp } from '../../state'
import type { ShortcutStore } from '../shortcuts/store'
import type { LensItem } from './RailLens.vue'
import type { MenuItem } from './RailMenu.vue'
import type { Shortcut } from '@/shared/types'

import { ArrowDown, ArrowUp, LayoutGrid, PanelBottomOpen, PanelLeftOpen, PinOff, Trash2 } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AppIcon from '../../components/AppIcon.vue'
import MiniPlayer from '../media/MiniPlayer.vue'
import ShortcutIcon from '../shortcuts/ShortcutIcon.vue'
import MoreSheet from './MoreSheet.vue'
import RailLens from './RailLens.vue'
import RailMenu from './RailMenu.vue'
import { routeTo } from '../media/navigate'
import { media } from '../media/store'
import { fitApps, useBar, watchTyping } from './bar'
import { useLens, useTags } from './lens'
import { notifications, refreshNotifications } from './notifications'
import { n, t } from '@/shared/l10n'

const props = defineProps<{ store: AppsStore, lineIcons: boolean, names: 'never' | 'hover' | 'tag' | 'always', mediaEnabled: boolean, shortcuts?: ShortcutStore | null, user?: { name: string, initials: string } }>()
const emit = defineEmits<{ (e: 'palette'): void }>()

const root = ref<HTMLElement | null>(null)

// Phones and tablets: the bar shows as many pinned apps as fit and "More" for the rest
// (features/rail/bar.ts); the desktop rail shows them all
const bar = useBar()
const length = ref(0)
/**
 * Room of the bar along its direction.
 *
 * @param r its box
 */
function measure(r: DOMRectReadOnly | undefined) {
	length.value = Math.floor((bar.value === 'side' ? r?.height : r?.width) ?? 0)
}
const sizer = new ResizeObserver(([entry]) => measure(entry?.contentRect))
const shownApps = computed(() => props.store.pinnedApps.value.slice(0, fitApps(bar.value, length.value, props.store.pinnedApps.value.length)))
const hiddenApps = computed(() => props.store.state.apps.filter((a) => !shownApps.value.includes(a)))
// not before the bar is measured: until then no app is in it, and "More" would light up on every page
const activeHidden = computed(() => length.value > 0 && hiddenApps.value.some((a) => a.id === props.store.state.active))
const moreDot = computed(() => hiddenApps.value.some((a) => a.unread > 0 || props.store.isFresh(a.id)))
const more = ref(false)
const moreButton = ref<HTMLElement | null>(null)
/**
 * Closes the sheet and gives the focus back to "More".
 */
function closeMore() {
	more.value = false
	nextTick(() => moreButton.value?.focus())
}
/**
 * Opens the sheet, with a fresh count of notifications.
 */
function openMore() {
	more.value = true
	refreshNotifications()
}
// In apps that fill the frame the bar can be folded away; a grip at the edge brings it back.
// Not remembered: the next page has its bar again.
const folded = ref(false)
watch(folded, (on) => document.documentElement.classList.toggle('nxe-folded', on))
watch(bar, (b) => {
	if (b === 'desktop') {
		folded.value = false
		more.value = false
	}
})
let stopTyping = () => {}
let rest: ReturnType<typeof setTimeout> | undefined
let waiting: ReturnType<typeof setTimeout> | undefined
onMounted(() => {
	if (root.value) {
		// at once, not when the observer reports: else the first picture is a bar with "More" alone
		measure(root.value.getBoundingClientRect())
		sizer.observe(root.value)
	}
	stopTyping = watchTyping()
	const standalone = window.matchMedia('(display-mode: standalone)').matches
	if (bar.value !== 'desktop' || standalone) {
		refreshNotifications()
	}
})
onBeforeUnmount(() => {
	sizer.disconnect()
	stopTyping()
	clearTimeout(rest)
	clearTimeout(waiting)
})
const menu = ref<{ label: string, items: MenuItem[], x: number, y: number, focus: string } | null>(null)

const shortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl+K'

/**
 *
 * @param app
 */
function label(app: RailApp): string {
	let s = app.name
	if (app.unread > 0) {
		s += ' – ' + n('%n unread', '%n unread', app.unread)
	}
	if (props.store.isFresh(app.id)) {
		s += ' – ' + t('new')
	}
	return s
}

/**
 *
 * @param e
 * @param app
 */
function onClick(e: MouseEvent, app: RailApp) {
	const active = app.id === props.store.state.active
	// Never reload the page that is playing
	if (active && media.localPlaying) {
		e.preventDefault()
		return
	}
	if (routeTo(app.href, app.id, e)) {
		e.preventDefault()
	}
}

/**
 *
 * @param e
 */
function onKey(e: KeyboardEvent) {
	const items = [...(root.value?.querySelectorAll<HTMLElement>('.nxe-rail__item') ?? [])].filter((x) => x.offsetParent !== null)
	const i = items.indexOf(document.activeElement as HTMLElement)
	if (i < 0) {
		return
	}
	const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1, Home: -999, End: 999 }[e.key]
	if (step) {
		e.preventDefault()
		items[Math.max(0, Math.min(items.length - 1, i + step))]?.focus()
	}
}

/**
 *
 * @param e
 */
function place(e: MouseEvent | KeyboardEvent) {
	e.preventDefault()
	const el = e.currentTarget as HTMLElement
	const r = el.getBoundingClientRect()
	return { x: r.right + 8, y: r.top, focus: el.dataset.focus ?? '' }
}

/**
 *
 * @param e
 * @param app
 */
function openMenu(e: MouseEvent | KeyboardEvent, app: RailApp) {
	const index = props.store.state.pinned.indexOf(app.id)
	const last = props.store.state.pinned.length - 1
	menu.value = {
		...place(e),
		label: app.name,
		items: [
			{ label: t('Move up'), icon: ArrowUp, disabled: index <= 0, run: () => props.store.move(app.id, index - 1) },
			{ label: t('Move down'), icon: ArrowDown, disabled: index >= last, run: () => props.store.move(app.id, index + 1) },
			{ label: t('Remove from rail'), icon: PinOff, refocus: false, run: () => props.store.unpin(app.id) },
		],
	}
}

/**
 *
 * @param e
 * @param sc
 */
function openShortcutMenu(e: MouseEvent | KeyboardEvent, sc: Shortcut) {
	const sh = props.shortcuts!
	const own = sh.state.own
	const index = own.findIndex((x) => x.id === sc.id)
	menu.value = {
		...place(e),
		label: sc.title,
		items: sc.shared
			? [{ label: t('Shared with you by your administration') }]
			: [
					{ label: t('Move up'), icon: ArrowUp, disabled: index <= 0, run: () => sh.move(sc.id, index - 1) },
					{ label: t('Move down'), icon: ArrowDown, disabled: index >= own.length - 1, run: () => sh.move(sc.id, index + 1) },
					{ label: t('Remove shortcut'), icon: Trash2, refocus: false, run: () => sh.remove(sc.id) },
				],
	}
}

/**
 *
 * @param refocus
 */
async function afterMenu(refocus: boolean) {
	const focus = menu.value?.focus
	menu.value = null
	await nextTick()
	if (refocus && focus) {
		root.value?.querySelector<HTMLElement>(`[data-focus="${CSS.escape(focus)}"]`)?.focus()
	}
}

/**
 *
 * @param e
 * @param sc
 */
function onShortcut(e: MouseEvent, sc: Shortcut) {
	if (props.shortcuts?.external(sc)) {
		return // opens in a new tab (target="_blank")
	}
	if (routeTo(new URL(sc.url, window.location.href).href, null, e)) {
		e.preventDefault()
	}
}
// phones and tablets list the shortcuts in the "More" sheet
const showShortcuts = computed(() => bar.value === 'desktop' && !!props.shortcuts && props.shortcuts.all.value.length > 0)

// The lens of the design (lens.ts): only where a mouse leads and the icons stand alone
const lensWanted = useLens()
const lens = computed(() => lensWanted.value && bar.value === 'desktop' && props.names !== 'always')
const lensItems = computed<LensItem[]>(() => lens.value
	? [
			...shownApps.value.map((app) => ({ key: 'app:' + app.id, app, count: app.unread, dot: props.store.isFresh(app.id) })),
			...(showShortcuts.value ? props.shortcuts!.all.value : []).map((sc) => ({ key: 'sc:' + sc.id, sc })),
			{ key: 'all', dot: props.store.hasFreshUnpinned.value },
		]
	: [])

// Names on hover: the icon unfolds into a pill with the name. The list of apps scrolls and would cut
// the pill off, so it is an element of its own, placed over the icon. The last one stays while
// it folds back, hence one per item instead of a single one that moves.
interface Pill { key: string, name: string, count: number, top: number, left: number, size: number, open: boolean, app?: RailApp, sc?: Shortcut, el: HTMLElement }
const FOLD_MS = 220
// With a lens the name waits until the lens has arrived, so it can be seen gliding
const LENS_MS = 160
const pills = ref<Pill[]>([])
// Or the icon stays as it is and the name appears as a label beside it: chosen in the settings,
// or by the design as long as the setting leaves the way of showing them open
const designTags = useTags()
const onHover = computed(() => props.names === 'hover' || props.names === 'tag')
const tag = computed(() => props.names === 'tag' || (props.names === 'hover' && designTags.value))
// Designs may let the mark of the active app travel to the item in use (is-pointed) and must not
// draw it below an open name (is-named). Between two items the last one counts, so nothing
// jumps back while the pointer moves along the bar.
const REST_MS = 220
const pointed = ref('')
// where the lens rests: the item in use, else the active app
const lensTarget = computed(() => pointed.value || 'app:' + props.store.state.active)
const isNamed = (key: string) => !tag.value && pills.value.some((p) => p.key === key && p.open)
/**
 * The pointer reached an item.
 *
 * @param e pointer event
 * @param key key of the item
 */
function point(e: PointerEvent, key: string) {
	if (e.pointerType === 'mouse') {
		clearTimeout(rest)
		pointed.value = key
	}
}
/**
 * The keyboard reached an item: the lens goes there as well.
 *
 * @param e focus event
 */
function focused(e: FocusEvent) {
	const el = e.target as HTMLElement
	if (el.dataset.focus && el.matches(':focus-visible')) {
		clearTimeout(rest)
		pointed.value = el.dataset.focus
	}
}
/** The pointer left the bar for good. */
function unpoint() {
	clearTimeout(rest)
	rest = setTimeout(() => { pointed.value = '' }, REST_MS)
}
const tip = (name: string) => onHover.value ? undefined : name

/**
 * Unfolds the name of an item.
 *
 * @param e pointer or focus event on the item
 * @param key unique key of the item
 * @param name name to show
 * @param more app or shortcut behind the item
 * @param more.app
 * @param more.sc
 */
function unfold(e: PointerEvent | FocusEvent, key: string, name: string, more: { app?: RailApp, sc?: Shortcut } = {}) {
	const el = e.currentTarget as HTMLElement
	const pointer = 'pointerType' in e
	if (!onHover.value || bar.value !== 'desktop' || (pointer ? e.pointerType !== 'mouse' : !el.matches(':focus-visible'))) {
		return
	}
	for (const p of pills.value) {
		if (p.key !== key) {
			fold(p.key)
		}
	}
	const r = el.getBoundingClientRect()
	const left = tag.value ? r.right : r.left
	const known = pills.value.find((p) => p.key === key)
	if (known) {
		Object.assign(known, { top: r.top, left, open: true })
		return
	}
	const add = () => pills.value.push({ key, name, count: more.app?.unread ?? 0, top: r.top, left, size: tag.value ? r.height : r.width, open: false, el, ...more })
	if (lens.value) {
		clearTimeout(waiting)
		waiting = setTimeout(() => {
			add()
			grow(key)
		}, LENS_MS)
		return
	}
	add()
	grow(key)
}
/**
 * Lets a name that has just been added unfold.
 *
 * @param key key of the item
 */
function grow(key: string) {
	// two frames: the folded state must be painted once before it can grow
	requestAnimationFrame(() => requestAnimationFrame(() => {
		const p = pills.value.find((x) => x.key === key)
		if (p) {
			p.open = true
		}
	}))
}
/**
 * Folds a name back and removes it when that is done.
 *
 * @param key key of the item
 */
function fold(key: string) {
	clearTimeout(waiting)
	const p = pills.value.find((x) => x.key === key)
	if (!p) {
		return
	}
	p.open = false
	setTimeout(() => { pills.value = pills.value.filter((x) => x.key !== key || x.open) }, FOLD_MS)
}
/**
 * The pointer left an item; going to its own name does not count.
 *
 * @param e pointer event
 * @param key key of the item
 */
function leave(e: PointerEvent, key: string) {
	if ((e.relatedTarget as HTMLElement | null)?.closest?.('.nxe-pill, .nxe-tag')?.getAttribute('data-key') !== key) {
		fold(key)
	}
}
/**
 * Click on a name: the same as on the icon below it.
 *
 * @param e click
 * @param p the name
 */
function onPill(e: MouseEvent, p: Pill) {
	if (p.app) {
		onClick(e, p.app)
	} else if (p.sc) {
		onShortcut(e, p.sc)
	} else {
		emit('palette')
	}
	fold(p.key)
}
/**
 * Context menu on a name, placed and focussed as if it came from the icon.
 *
 * @param e context menu event
 * @param p the name
 */
function pillMenu(e: MouseEvent, p: Pill) {
	if (p.app || p.sc) {
		e.preventDefault()
		fold(p.key)
		p.el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
	}
}
</script>

<template>
	<nav
		id="nxe-rail"
		ref="root"
		class="nxe-rail"
		:class="{ 'has-lens': lens }"
		:aria-label="t('Apps')"
		@pointerenter="pointed && point($event, pointed)"
		@pointerleave="unpoint"
		@focusin="focused"
		@focusout="unpoint"
		@keydown="onKey">
		<div class="nxe-rail__list">
			<a
				v-for="(app, i) in shownApps"
				:key="app.id"
				class="nxe-rail__item"
				:class="{ 'is-active': app.id === store.state.active, 'is-pointed': pointed === 'app:' + app.id, 'is-named': isNamed('app:' + app.id) }"
				:href="app.href"
				:data-index="i"
				:data-focus="'app:' + app.id"
				:aria-current="app.id === store.state.active ? 'page' : undefined"
				:aria-label="label(app)"
				:title="tip(app.name)"
				@pointerenter="point($event, 'app:' + app.id), unfold($event, 'app:' + app.id, app.name, { app })"
				@pointerleave="leave($event, 'app:' + app.id)"
				@focus="unfold($event, 'app:' + app.id, app.name, { app })"
				@blur="fold('app:' + app.id)"
				@click="onClick($event, app)"
				@contextmenu="openMenu($event, app)"
				@keydown.shift.f10="openMenu($event, app)">
				<AppIcon :app="app" :line="lineIcons" />
				<span class="nxe-rail__label" aria-hidden="true">{{ app.name }}</span>
				<span v-if="app.unread > 0" class="nxe-badge" aria-hidden="true">{{ Math.min(app.unread, 99) }}</span>
				<span v-else-if="store.isFresh(app.id)" class="nxe-dot" aria-hidden="true" />
			</a>
			<template v-if="showShortcuts">
				<span class="nxe-rail__sep nxe-rail__sep--inner" aria-hidden="true" />
				<a
					v-for="sc in shortcuts!.all.value"
					:key="sc.id"
					class="nxe-rail__item nxe-rail__shortcut"
					:class="{ 'is-pointed': pointed === 'sc:' + sc.id, 'is-named': isNamed('sc:' + sc.id) }"
					:href="sc.url"
					:data-focus="'sc:' + sc.id"
					:target="shortcuts!.external(sc) ? '_blank' : undefined"
					:rel="shortcuts!.external(sc) ? 'noopener noreferrer' : undefined"
					:aria-label="sc.title + (sc.shared ? ' – ' + t('shared') : '')"
					:title="tip(sc.title)"
					@pointerenter="point($event, 'sc:' + sc.id), unfold($event, 'sc:' + sc.id, sc.title, { sc })"
					@pointerleave="leave($event, 'sc:' + sc.id)"
					@focus="unfold($event, 'sc:' + sc.id, sc.title, { sc })"
					@blur="fold('sc:' + sc.id)"
					@click="onShortcut($event, sc)"
					@contextmenu="openShortcutMenu($event, sc)"
					@keydown.shift.f10="openShortcutMenu($event, sc)">
					<ShortcutIcon :shortcut="sc" :strokeWidth="1.6" />
					<span class="nxe-rail__label" aria-hidden="true">{{ sc.title }}</span>
					<span v-if="sc.shared" class="nxe-rail__shared" aria-hidden="true" />
				</a>
			</template>
		</div>
		<span class="nxe-rail__sep" aria-hidden="true" />
		<button
			v-if="bar !== 'desktop'"
			ref="moreButton"
			type="button"
			class="nxe-rail__item nxe-rail__more"
			:class="{ 'is-active': more || activeHidden }"
			:aria-label="notifications.count ? t('More – {n} notifications', { n: notifications.count }) : t('More')"
			aria-haspopup="dialog"
			:aria-expanded="more"
			@click="more ? closeMore() : openMore()">
			<LayoutGrid
				class="nxe-icon"
				:size="20"
				:stroke-width="1.6"
				aria-hidden="true" />
			<span class="nxe-rail__label" aria-hidden="true">{{ t('More') }}</span>
			<span v-if="notifications.count" class="nxe-badge" aria-hidden="true">{{ Math.min(notifications.count, 99) }}</span>
			<span v-else-if="moreDot || store.hasFreshUnpinned.value" class="nxe-dot" aria-hidden="true" />
		</button>
		<button
			v-else
			type="button"
			class="nxe-rail__item nxe-rail__all"
			:class="{ 'is-named': isNamed('all') }"
			data-focus="all"
			:aria-label="t('All apps and search ({shortcut})', { shortcut })"
			:title="tip(t('All apps and search ({shortcut})', { shortcut }))"
			aria-haspopup="dialog"
			@pointerenter="point($event, 'all'), unfold($event, 'all', t('All apps'))"
			@pointerleave="leave($event, 'all')"
			@focus="unfold($event, 'all', t('All apps'))"
			@blur="fold('all')"
			@click="emit('palette')">
			<LayoutGrid
				class="nxe-icon"
				:size="20"
				:stroke-width="1.6"
				aria-hidden="true" />
			<span class="nxe-rail__label" aria-hidden="true">{{ t('All apps') }}</span>
			<span v-if="store.hasFreshUnpinned.value" class="nxe-dot" aria-hidden="true" />
		</button>
		<RailLens
			v-if="lens"
			:items="lensItems"
			:target="lensTarget"
			:lineIcons="lineIcons"
			:rail="root" />
		<component
			:is="p.app || p.sc ? 'a' : 'button'"
			v-for="p in pills"
			:key="p.key"
			:class="{ 'nxe-pill': !tag, 'nxe-tag': tag, 'is-open': p.open, 'is-active': !!p.app && p.app.id === store.state.active }"
			:type="p.app || p.sc ? undefined : 'button'"
			:href="p.app?.href ?? p.sc?.url"
			:target="p.sc && shortcuts!.external(p.sc) ? '_blank' : undefined"
			:rel="p.sc && shortcuts!.external(p.sc) ? 'noopener noreferrer' : undefined"
			:data-key="p.key"
			:style="{ top: p.top + 'px', left: p.left + 'px', '--nxe-pill': p.size + 'px' }"
			tabindex="-1"
			aria-hidden="true"
			@pointerleave="fold(p.key)"
			@contextmenu="pillMenu($event, p)"
			@click="onPill($event, p)">
			<span v-if="!tag" class="nxe-pill__i">
				<AppIcon v-if="p.app" :app="p.app" :line="lineIcons" />
				<ShortcutIcon v-else-if="p.sc" :shortcut="p.sc" :strokeWidth="1.6" />
				<LayoutGrid
					v-else
					class="nxe-icon"
					:size="20"
					:stroke-width="1.6" />
			</span>
			<span :class="tag ? 'nxe-tag__t' : 'nxe-pill__t'">{{ p.name }}</span>
			<span v-if="p.count && !tag" class="nxe-pill__n">{{ Math.min(p.count, 99) }}</span>
		</component>
		<MiniPlayer v-if="mediaEnabled" />
		<Teleport to="body">
			<MoreSheet
				v-if="more"
				:store="store"
				:bar="bar"
				:lineIcons="lineIcons"
				:shortcuts="shortcuts"
				:user="user ?? { name: '', initials: '' }"
				@close="closeMore"
				@palette="emit('palette')"
				@fold="folded = true" />
			<button
				v-if="folded"
				type="button"
				class="nxe-grip"
				:class="'nxe-grip--' + bar"
				:aria-label="t('Show the app bar')"
				@click="folded = false">
				<component :is="bar === 'side' ? PanelLeftOpen : PanelBottomOpen" :size="18" aria-hidden="true" />
			</button>
		</Teleport>
		<RailMenu
			v-if="menu"
			:label="menu.label"
			:items="menu.items"
			:x="menu.x"
			:y="menu.y"
			@done="afterMenu" />
	</nav>
</template>
