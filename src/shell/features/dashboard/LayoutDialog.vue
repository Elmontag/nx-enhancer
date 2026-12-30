<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { NavApp, Place, Size } from '@/shared/types'

import { generateUrl } from '@nextcloud/router'
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-vue-next'
import { computed, nextTick, ref } from 'vue'
import WidgetIcon from './WidgetIcon.vue'
import { about, isAdminWidget, isOurs, mergeLayout, moveTo, nameOfApp, unavailable } from './catalog'
import { allPlaces, HEAD_WIDGETS, panelInfos, setPlaces, sizeOf, sizesFor } from './panels'
import { ocs } from '@/shared/api'
import { NC } from '@/shared/compat'
import { t } from '@/shared/l10n'
import { savePrefs } from '@/shared/prefs'

/**
 * "Customize the start page": on one side what is on the page, in its order and with its sizes,
 * on the other side what can be added, by origin. Nothing changes until "Apply".
 * The choice and the order are stored in Nextcloud's own dashboard settings.
 */
const props = defineProps<{ sizes: Record<string, Size>, apps: NavApp[], isAdmin: boolean }>()
const emit = defineEmits<{ (e: 'sizes', sizes: Record<string, Size>): void }>()

const dlg = ref<HTMLDialogElement | null>(null)
const infos = panelInfos()
const missing = unavailable()
let stored: string[] = []
const order = ref<string[]>([])
const draft = ref<Record<string, Size>>({})
const places = ref<Record<string, Place>>({})
const busy = ref(false)
const error = ref('')
const live = ref('')
const dragged = ref<string | null>(null)

const LABEL: Record<Size, [string, () => string]> = {
	t: [t('Header'), () => t('In the header')],
	h: ['½', () => t('flat')],
	s: ['S', () => t('Small')],
	m: ['M', () => t('Medium')],
	l: ['L', () => t('Large')],
}
const title = (id: string) => infos[id]?.title || id
const chosen = computed(() => [
	{ key: 'start', title: props.isAdmin ? t('Start page') : '', ids: order.value.filter((id) => !isAdminWidget(id)) },
	{ key: 'admin', title: t('Administration tab'), ids: order.value.filter(isAdminWidget) },
].filter((g) => g.ids.length))
const more = computed(() => {
	const free = Object.keys(infos).filter((id) => !order.value.includes(id))
	const off = (admin: boolean) => missing.filter((x) => isAdminWidget(x.id) === admin)
	return [
		{ key: 'ours', title: 'NX Enhancer', ids: free.filter((id) => isOurs(id) && !isAdminWidget(id)), off: off(false) },
		{ key: 'admin', title: t('For the administration tab'), ids: free.filter(isAdminWidget), off: off(true) },
		{ key: 'others', title: t('From other apps'), ids: free.filter((id) => !isOurs(id)).sort((a, b) => title(a).localeCompare(title(b))), off: [] },
	].filter((g) => g.ids.length || g.off.length)
})

/** Opens the dialog with what is stored now; cards may have been dragged since the page was loaded. */
async function open() {
	error.value = ''
	live.value = ''
	draft.value = { ...props.sizes }
	places.value = allPlaces()
	stored = []
	order.value = []
	dlg.value?.showModal()
	busy.value = true
	try {
		// @nc-compat 34-35: the dashboard stores its layout over OCS v3
		stored = (await ocs<{ layout?: string[] }>('GET', 'apps/dashboard/api/v3/layout'))?.layout ?? []
		order.value = stored.filter((id) => infos[id])
		busy.value = false
		await nextTick()
		dlg.value?.querySelector<HTMLElement>('.nxe-cust__col h3')?.focus()
	} catch {
		// without the stored layout saving would lose it: "Apply" stays off
		error.value = t('The start page could not be loaded. Please try again.')
	}
}

/**
 * Adds a widget at the end.
 *
 * @param id widget id
 */
function add(id: string) {
	order.value = [...order.value, id]
	live.value = t('{app} added', { app: title(id) })
}
/**
 * Takes a widget off the page.
 *
 * @param id widget id
 */
function remove(id: string) {
	order.value = order.value.filter((x) => x !== id)
	live.value = t('{app} removed', { app: title(id) })
}
/**
 * Moves a widget by one place among those of its group.
 *
 * @param ids widgets of the group
 * @param id widget to move
 * @param by -1 or 1
 */
function step(ids: string[], id: string, by: number) {
	const i = ids.indexOf(id) + by
	if (ids[i]) {
		order.value = moveTo(order.value, id, ids[i])
		live.value = t('{app} moved to position {pos}', { app: title(id), pos: i + 1 })
	}
}
/**
 * Sorting with the mouse: the dragged row takes the place of the one below the pointer.
 *
 * @param id row below the pointer
 */
function over(id: string) {
	if (dragged.value && dragged.value !== id && isAdminWidget(dragged.value) === isAdminWidget(id)) {
		order.value = moveTo(order.value, dragged.value, id)
	}
}

/**
 * Chooses the size of a widget, or its place in the header; the size stays for the way back.
 *
 * @param id widget id
 * @param s the choice
 */
function resize(id: string, s: Size) {
	if (places.value[id]) {
		places.value = { ...places.value, [id]: s === 't' ? 'header' : 'card' }
	}
	if (s !== 't') {
		draft.value = { ...draft.value, [id]: s }
	}
}

/** Saves. Sizes show at once, a changed choice or order needs the page to load again. */
async function save() {
	busy.value = true
	error.value = ''
	try {
		const sizes = { ...draft.value }
		if (JSON.stringify(sizes) !== JSON.stringify(props.sizes)) {
			await savePrefs({ dashboard_sizes: sizes })
		}
		const now = allPlaces()
		const changed = Object.keys(places.value).filter((id) => places.value[id] !== now[id])
		if (changed.length) {
			await savePrefs(Object.fromEntries(changed.map((id) => [HEAD_WIDGETS[id], places.value[id]])))
			setPlaces(places.value)
		}
		if (changed.length || JSON.stringify(sizes) !== JSON.stringify(props.sizes)) {
			emit('sizes', sizes)
		}
		const layout = mergeLayout(order.value, stored, Object.keys(infos))
		if (order.value.join() !== stored.filter((id) => infos[id]).join()) {
			await ocs('POST', 'apps/dashboard/api/v3/layout', { layout })
			window.location.reload()
			return
		}
		dlg.value?.close()
	} catch {
		error.value = t('Could not save. Please try again.')
	}
	busy.value = false
}

/** Nextcloud's dialog: weather and status of its own header, the app store. */
function nextcloudDialog() {
	dlg.value?.close()
	document.querySelector<HTMLElement>(NC.dashboardEditButton)?.click()
}

defineExpose({ open })
</script>

<template>
	<dialog
		ref="dlg"
		class="nxe-cust"
		aria-labelledby="nxe-cust-title"
		@click.self="dlg?.close()">
		<header class="nxe-cust__head">
			<h2 id="nxe-cust-title">
				{{ t('Customize the start page') }}
			</h2>
			<button
				type="button"
				class="nxe-iconbtn"
				:aria-label="t('Close')"
				@click="dlg?.close()">
				<X :size="18" aria-hidden="true" />
			</button>
		</header>
		<div class="nxe-cust__cols" :aria-busy="busy">
			<section class="nxe-cust__col" aria-labelledby="nxe-cust-on">
				<div class="nxe-cust__intro">
					<h3 id="nxe-cust-on" tabindex="-1">
						{{ t('On your start page') }}
					</h3>
					<p class="nxe-cust__hint">
						{{ t('Drag to sort · S ⅓ · M ⅔ · L whole row') }}
					</p>
				</div>
				<div v-for="g in chosen" :key="g.key" class="nxe-cust__group">
					<h4 v-if="g.title">
						{{ g.title }}
					</h4>
					<ul>
						<li
							v-for="(id, i) in g.ids"
							:key="id"
							class="nxe-cust__row nxe-cust__row--on"
							:class="{ 'is-dragged': dragged === id }"
							:data-widget="id"
							draggable="true"
							@dragstart="dragged = id; $event.dataTransfer?.setData('text/plain', title(id))"
							@dragenter.prevent="over(id)"
							@dragover.prevent
							@drop.prevent
							@dragend="dragged = null"
							@keydown.alt.up.prevent="step(g.ids, id, -1)"
							@keydown.alt.down.prevent="step(g.ids, id, 1)">
							<WidgetIcon :info="infos[id]!" />
							<span class="nxe-cust__name"><b>{{ title(id) }}</b><small v-if="about(infos[id]!, apps)">{{ about(infos[id]!, apps) }}</small></span>
							<fieldset class="nxe-seg">
								<legend class="hidden-visually">
									{{ t('Size of {widget}', { widget: title(id) }) }}
								</legend>
								<label v-for="s in sizesFor(id)" :key="s" :title="LABEL[s][1]()">
									<input
										type="radio"
										:name="'nxe-size-' + id"
										:value="s"
										:aria-label="LABEL[s][1]()"
										:checked="sizeOf(id, draft, places) === s"
										@change="resize(id, s)">
									<span aria-hidden="true">{{ LABEL[s][0] }}</span>
								</label>
							</fieldset>
							<span class="nxe-cust__do">
								<button
									type="button"
									class="nxe-iconbtn"
									:disabled="i === 0"
									:aria-label="t('Move {name} up', { name: title(id) })"
									@click="step(g.ids, id, -1)"><ArrowUp :size="16" aria-hidden="true" /></button>
								<button
									type="button"
									class="nxe-iconbtn"
									:disabled="i === g.ids.length - 1"
									:aria-label="t('Move {name} down', { name: title(id) })"
									@click="step(g.ids, id, 1)"><ArrowDown :size="16" aria-hidden="true" /></button>
								<button
									type="button"
									class="nxe-iconbtn"
									:title="t('Remove from the start page')"
									:aria-label="t('Remove {app}', { app: title(id) })"
									@click="remove(id)"><X :size="16" aria-hidden="true" /></button>
							</span>
						</li>
					</ul>
				</div>
				<p v-if="!order.length && !busy" class="nxe-cust__empty">
					{{ t('Nothing here yet. Add widgets from the list.') }}
				</p>
			</section>
			<section class="nxe-cust__col nxe-cust__col--more" aria-labelledby="nxe-cust-more">
				<div class="nxe-cust__intro">
					<h3 id="nxe-cust-more">
						{{ t('Add widgets') }}
					</h3>
				</div>
				<div v-for="g in more" :key="g.key" class="nxe-cust__group">
					<h4>{{ g.title }}</h4>
					<ul>
						<li
							v-for="id in g.ids"
							:key="id"
							class="nxe-cust__row"
							:data-widget="id">
							<WidgetIcon :info="infos[id]!" />
							<span class="nxe-cust__name"><b>{{ title(id) }}</b><small v-if="about(infos[id]!, apps)">{{ about(infos[id]!, apps) }}</small></span>
							<button
								type="button"
								class="nxe-iconbtn"
								:title="t('Add')"
								:aria-label="t('Add {app}', { app: title(id) })"
								:disabled="busy"
								@click="add(id)">
								<Plus :size="18" aria-hidden="true" />
							</button>
						</li>
						<li
							v-for="x in g.off"
							:key="x.id"
							class="nxe-cust__row is-off"
							:data-widget="x.id">
							<WidgetIcon :info="{ id: x.id, title: x.title, iconClass: '', iconUrl: '' }" />
							<span class="nxe-cust__name">
								<b>{{ x.title }}</b>
								<small>
									{{ x.needs.length > 1 ? t('Not available, needs one of these apps:') : t('Not available, needs the app') }}
									<template v-for="(need, k) in x.needs" :key="need"><template v-if="k">, </template><a v-if="isAdmin" :href="generateUrl('/settings/apps/organization/{id}', { id: need })">{{ nameOfApp(need) }}</a><template v-else>{{ nameOfApp(need) }}</template></template>
								</small>
							</span>
						</li>
					</ul>
				</div>
			</section>
		</div>
		<footer class="nxe-cust__foot">
			<p v-if="error" class="nxe-cust__error" role="alert">
				{{ error }}
			</p>
			<button type="button" class="nxe-btn2" @click="nextcloudDialog">
				{{ t('More options of Nextcloud …') }}
			</button>
			<button
				type="button"
				class="nxe-btn2"
				:disabled="!Object.keys(draft).length"
				@click="draft = {}">
				{{ t('Reset sizes') }}
			</button>
			<span class="nxe-cust__spacer" />
			<button type="button" class="nxe-btn2" @click="dlg?.close()">
				{{ t('Cancel') }}
			</button>
			<button
				type="button"
				class="nxe-btn"
				:disabled="busy"
				@click="save">
				{{ t('Apply') }}
			</button>
		</footer>
		<p class="hidden-visually" aria-live="polite">
			{{ live }}
		</p>
	</dialog>
</template>
