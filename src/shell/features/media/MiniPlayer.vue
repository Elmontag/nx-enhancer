<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, watchEffect } from 'vue'
import PlayerControls from './PlayerControls.vue'
import PlayerCover from './PlayerCover.vue'
import { BOTTOM_QUERY } from '../rail/bar'
import { askHost, keptOnStage, stageOwner } from './stage'
import { elsewhere, media } from './store'
import { t } from '@/shared/l10n'

/**
 * Media that plays in another page (below the stage or in another tab).
 * Desktop: the cover sits in the rail and unfolds to title and controls.
 * Phones and upright tablets: a strip above the bar at the bottom.
 */
const CLOSE_MS = 250
const narrowQuery = window.matchMedia(BOTTOM_QUERY)
const narrow = ref(narrowQuery.matches)
const now = ref(Date.now())
const progress = computed(() => {
	const s = elsewhere.value
	return s?.dur ? Math.min(1, (s.pos + (s.playing ? Math.max(0, now.value - media.seen) / 1000 : 0)) / s.dur) : 0
})
const title = computed(() => elsewhere.value?.title || t('Music'))
const artist = computed(() => elsewhere.value?.artist || elsewhere.value?.album || '')

const anchor = ref<HTMLButtonElement | null>(null)
const panel = ref<HTMLElement | null>(null)
const open = ref(false)
const pos = ref({ left: '0', bottom: '0' })
let closing: ReturnType<typeof setTimeout> | undefined

/**
 * Unfolds the player over the cover.
 *
 * @param focus move the focus to play/pause (keyboard and touch)
 */
async function unfold(focus: boolean) {
	clearTimeout(closing)
	const r = anchor.value?.getBoundingClientRect()
	if (!open.value && r) {
		// 8 px padding and 1 px line around the cover: it stays exactly where it was
		pos.value = { left: r.left - 9 + 'px', bottom: window.innerHeight - r.bottom - 9 + 'px' }
		open.value = true
		document.addEventListener('pointerdown', outside, true)
		document.addEventListener('keydown', onKey, true)
		await nextTick()
		try {
			panel.value?.showPopover() // top layer: nothing covers it
		} catch {
			// not supported: position and z-index do
		}
	}
	if (focus) {
		panel.value?.querySelector<HTMLElement>('.nxe-player__main')?.focus()
	}
}
/**
 * Folds the player back.
 *
 * @param {boolean} refocus put the focus back on the cover
 */
function fold(refocus = false) {
	clearTimeout(closing)
	if (!open.value) {
		return
	}
	open.value = false
	document.removeEventListener('pointerdown', outside, true)
	document.removeEventListener('keydown', onKey, true)
	if (refocus) {
		anchor.value?.focus()
	}
}
/** The pointer left: folds back after a moment, unless the keyboard is in use inside. */
function leave() {
	clearTimeout(closing)
	closing = setTimeout(() => {
		if (!panel.value?.querySelector(':focus-visible')) {
			fold()
		}
	}, CLOSE_MS)
}
/**
 * Something else was used.
 *
 * @param e pointer event
 */
function outside(e: PointerEvent) {
	if (!panel.value?.contains(e.target as Node) && !anchor.value?.contains(e.target as Node)) {
		fold()
	}
}
/**
 * Escape closes.
 *
 * @param e key event
 */
function onKey(e: KeyboardEvent) {
	if (e.key === 'Escape') {
		e.stopPropagation()
		fold(true)
	}
}
/**
 * Mouse over the cover; touch opens with a tap.
 *
 * @param e pointer event
 */
function enter(e: PointerEvent) {
	if (e.pointerType === 'mouse') {
		unfold(false)
	}
}

/** To the page that plays. */
function goToPlayer() {
	const host = elsewhere.value?.host
	fold()
	if (host && stageOwner() === host) {
		askHost('nxe:stage:close')
	} else if (host && keptOnStage() === host) {
		askHost('nxe:stage:reveal', { host })
	} else if (host) {
		// another tab: bring it to the front (works where the browser allows it)
		window.open('', 'nxe-media-' + host)?.focus()
	}
}

/**
 *
 */
function onNarrow() {
	narrow.value = narrowQuery.matches
	fold()
}
let tick: ReturnType<typeof setInterval> | undefined
onMounted(() => {
	narrowQuery.addEventListener('change', onNarrow)
	window.addEventListener('resize', onNarrow)
	tick = setInterval(() => { now.value = Date.now() }, 1000)
})
onBeforeUnmount(() => {
	fold()
	clearInterval(tick)
	narrowQuery.removeEventListener('change', onNarrow)
	window.removeEventListener('resize', onNarrow)
})
watch(elsewhere, (s) => {
	now.value = Date.now()
	if (!s) {
		fold()
	}
})
// The strip takes its height from the content above it
watchEffect(() => document.documentElement.classList.toggle('nxe-has-strip', narrow.value && !!elsewhere.value))
</script>

<template>
	<template v-if="elsewhere">
		<Teleport v-if="narrow" to="body">
			<section class="nxe-player nxe-player--strip" :aria-label="t('Mini player')">
				<button
					type="button"
					class="nxe-player__go"
					:aria-label="t('Go to player') + ': ' + title"
					@click="goToPlayer">
					<PlayerCover :art="elsewhere.art" />
					<span class="nxe-player__text"><b>{{ title }}</b><span v-if="artist">{{ artist }}</span></span>
				</button>
				<PlayerControls :state="elsewhere" short />
				<i class="nxe-player__bar" :style="{ width: progress * 100 + '%' }" aria-hidden="true" />
			</section>
		</Teleport>
		<template v-else>
			<button
				ref="anchor"
				type="button"
				class="nxe-rail__item nxe-rail__player"
				:aria-label="t('Mini player') + ': ' + title"
				:aria-expanded="open"
				@pointerenter="enter"
				@pointerleave="leave"
				@click="unfold(true)">
				<PlayerCover :art="elsewhere.art" :progress="progress" />
			</button>
			<section
				v-if="open"
				ref="panel"
				class="nxe-player nxe-player--pill"
				popover="manual"
				:style="pos"
				:aria-label="t('Mini player')"
				@pointerenter="unfold(false)"
				@pointerleave="leave">
				<button
					type="button"
					class="nxe-player__go"
					:aria-label="t('Go to player') + ': ' + title"
					@click="goToPlayer">
					<PlayerCover :art="elsewhere.art" :progress="progress" />
					<span class="nxe-player__text"><b>{{ title }}</b><span v-if="artist">{{ artist }}</span></span>
				</button>
				<PlayerControls :state="elsewhere" />
			</section>
		</template>
	</template>
</template>
