<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { About } from './components/about'
import type { AppInfo } from './components/AppOrder.vue'
import type { Option } from './components/ChipPicker.vue'
import type { SaveState, Values } from './useConfig'

import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import AccessBar from './admin/AccessBar.vue'
import ModuleDetail from './admin/ModuleDetail.vue'
import ModuleTile from './admin/ModuleTile.vue'
import AboutFooter from './components/AboutFooter.vue'
import SaveIndicator from './components/SaveIndicator.vue'
import { GROUPS, tileFromHash, TILES } from './admin/modules'
import { useConfig } from './useConfig'
import { ocs } from '@/shared/api'

/**
 * The administration page: a tile per module, the settings of the chosen one beside it.
 * Both administration forms (interface, design) mount this page; `can` says which parts the
 * account may change, the server checks again on every write.
 */
const props = defineProps<{
	initial: {
		can: { interface: boolean, design: boolean }
		values?: Values
		groups?: Option[]
		apps?: AppInfo[]
		template?: string
		about?: About
	}
}>()

const can = props.initial.can
const cfg = useConfig('apps/nxenhancer/api/v1/admin/config', props.initial.values ?? {})
const { values, errors } = cfg
const tiles = computed(() => TILES.filter((x) => (x.design ? can.design : can.interface)))
const groups = computed(() => GROUPS.map((g) => ({ ...g, tiles: tiles.value.filter((x) => x.group === g.id) })).filter((g) => g.tiles.length))

const selectedId = ref((tileFromHash(window.location.hash) ?? tiles.value[0])?.id ?? '')
const selected = computed(() => tiles.value.find((x) => x.id === selectedId.value) ?? tiles.value[0] ?? null)
const detail = ref<HTMLElement | null>(null)

/**
 * Shows the settings of a tile; the address keeps it for a reload or a link.
 *
 * @param id tile
 */
async function open(id: string) {
	selectedId.value = id
	history.replaceState(history.state, '', '#' + id)
	await nextTick()
	// one column: the settings are below the tiles
	if (detail.value && window.matchMedia('(max-width: 1100px)').matches) {
		detail.value.scrollIntoView({ behavior: 'smooth', block: 'start' })
	}
}
/**
 *
 */
function onHash() {
	const tile = tileFromHash(window.location.hash)
	if (tile && tiles.value.includes(tile)) {
		selectedId.value = tile.id
	}
}
onMounted(() => window.addEventListener('hashchange', onHash))
onBeforeUnmount(() => window.removeEventListener('hashchange', onHash))

const locked = computed(() => (Array.isArray(values.locked_keys) ? (values.locked_keys as string[]) : []))
const setLocked = (key: string, on: boolean) => cfg.set('locked_keys', on ? [...locked.value, key] : locked.value.filter((k) => k !== key), true)
const set = (key: string, value: unknown, now = true) => cfg.set(key, value, now)
const isOn = (feature?: string) => !feature || values[feature] === true

// the design saves through its own API: the newer of both states is shown
const designState = ref<SaveState>('idle')
const lastSaved = ref<'interface' | 'design'>('interface')
const state = computed(() => (lastSaved.value === 'design' ? designState.value : cfg.state.value))
/**
 *
 * @param s
 */
function onDesignState(s: SaveState) {
	designState.value = s
	lastSaved.value = 'design'
}
/**
 *
 * @param key
 * @param value
 * @param now
 */
function setAndTrack(key: string, value: unknown, now?: boolean) {
	lastSaved.value = 'interface'
	return set(key, value, now)
}

const template = ref(props.initial.template ?? '')
const status = (id: string) => (id === 'design' ? template.value : TILES.find((x) => x.id === id)?.status?.(values) ?? '')

const providers = ref<Option[]>([])
onMounted(async () => {
	if (!can.interface) {
		return
	}
	try {
		// the admin's own provider list; providers are the same for everyone, the results are not
		const list = await ocs<Array<{ id?: unknown, name?: unknown }>>('GET', 'search/providers')
		providers.value = (list ?? []).filter((p) => typeof p.id === 'string').map((p) => ({ id: String(p.id), name: String(p.name ?? p.id) }))
	} catch {
		providers.value = []
	}
})
</script>

<template>
	<div class="nxe-admin" :class="{ 'nxe-admin--single': tiles.length < 2 }">
		<header class="nxe-admin__head">
			<h2 class="nxe-admin__title">
				NX Enhancer
			</h2>
			<SaveIndicator :state="state" />
			<span class="nxe-grow" />
			<AccessBar
				v-if="can.interface"
				:values="values"
				:errors="errors"
				:groups="initial.groups ?? []"
				@set="setAndTrack" />
		</header>

		<div v-if="tiles.length > 1" class="nxe-modules">
			<section
				v-for="g in groups"
				:key="g.id"
				class="nxe-modules__group"
				:aria-labelledby="'nxe-group-' + g.id">
				<h3 :id="'nxe-group-' + g.id" class="nxe-modules__title">
					{{ g.label() }}
				</h3>
				<ul class="nxe-modules__list">
					<ModuleTile
						v-for="tile in g.tiles"
						:key="tile.id"
						:tile="tile"
						:on="isOn(tile.feature)"
						:selected="selected?.id === tile.id"
						:status="status(tile.id)"
						@open="open(tile.id)"
						@toggle="setAndTrack(tile.feature!, $event)" />
				</ul>
			</section>
		</div>

		<div ref="detail" class="nxe-admin__detail">
			<ModuleDetail
				v-if="selected"
				:key="selected.id"
				:tile="selected"
				:values="values"
				:errors="errors"
				:locked="locked"
				:groups="initial.groups ?? []"
				:apps="initial.apps ?? []"
				:providers="providers"
				@set="setAndTrack"
				@lock="(k, on) => { lastSaved = 'interface'; setLocked(k, on) }"
				@designState="onDesignState"
				@template="template = $event" />
		</div>
		<AboutFooter v-if="initial.about" class="nxe-admin__about" :about="initial.about" />
	</div>
</template>
