<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { SaveState } from '../useConfig'
import type { Colours, OwnDesign, Template } from './design'

import { generateUrl } from '@nextcloud/router'
import { Brush, Check, ExternalLink, FileUp } from 'lucide-vue-next'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcLoadingIcon from '@nextcloud/vue/components/NcLoadingIcon'
import NcNoteCard from '@nextcloud/vue/components/NcNoteCard'
import Toggle from '../components/Toggle.vue'
import CssEditor from './CssEditor.vue'
import CustomizeTemplate from './CustomizeTemplate.vue'
import OwnDesignEditor from './OwnDesignEditor.vue'
import ThemeThumb from './ThemeThumb.vue'
import { useConfig } from '../useConfig'
import { CSS_MAX, designerUrl, importedDesign, newDesign, OWN_MAX, ownDesigns, ownLook, readDesign } from './design'
import { ocs } from '@/shared/api'
import { t } from '@/shared/l10n'
import { refreshTheme } from '@/shared/liveTheme'

/**
 * One choice of design: a bundled template or an own design (template as base plus own CSS).
 * The supplement CSS applies to every design. Saved through the separately delegable API.
 */
const emit = defineEmits<{ (e: 'state', s: SaveState): void, (e: 'template', name: string): void }>()
const PATH = 'apps/nxenhancer/api/v1/admin/theme'

const loading = ref(true)
const failed = ref(false)
const templates = ref<Template[]>([])
// Nextcloud's colours without any design, from the server: the page itself wears the active one
const nextcloud = ref<Colours>({ primary: '', background: '' })
const cfg = ref<ReturnType<typeof useConfig> | null>(null)
const supplement = ref('')
const supplementSaved = ref('')

onMounted(async () => {
	try {
		const d = await ocs<{ values: Record<string, unknown>, templates: Template[], nextcloud?: Colours }>('GET', PATH)
		templates.value = (d.templates ?? []).filter((x) => /^[a-z0-9-]{1,64}$/.test(x.id))
		nextcloud.value = { primary: String(d.nextcloud?.primary ?? ''), background: String(d.nextcloud?.background ?? '') }
		cfg.value = useConfig(PATH, d.values)
		supplement.value = supplementSaved.value = String(d.values.theme_custom_css ?? '')
	} catch {
		failed.value = true
	} finally {
		loading.value = false
	}
})

const own = computed(() => ownDesigns(cfg.value?.values.theme_own))
const current = computed(() => String(cfg.value?.values.theme_template ?? ''))
const currentOwn = computed(() => own.value.find((d) => d.id === current.value))
const currentName = computed(() => currentOwn.value?.name ?? templates.value.find((x) => x.id === current.value)?.name ?? t('Nextcloud default'))
watch(currentName, (name) => emit('template', name), { immediate: true })
watch(() => cfg.value?.state, (s) => s && emit('state', s))
const designer = designerUrl(document.documentElement.lang)
const theming = generateUrl('/settings/admin/theming')
/** Read once per change, the CSS of a design can be large. */
const looks = computed(() => new Map(own.value.map((d) => [d.id, ownLook(d, templates.value, nextcloud.value)])))

/**
 * @param id template or own design, '' for none
 */
async function choose(id: string) {
	await cfg.value?.set('theme_template', id, true)
	if (!cfg.value?.errors.theme_template) {
		show()
	}
}

/** Shows the saved state at once; if that fails, the next page load shows it. */
function show() {
	refreshTheme().catch(() => {})
}

/**
 * Stores the list of own designs; the choice follows only once the list is saved.
 *
 * @param list all own designs
 */
async function store(list: OwnDesign[]): Promise<boolean> {
	await cfg.value?.set('theme_own', list, true)
	const ok = !cfg.value?.errors.theme_own
	if (ok && list.some((d) => d.id === current.value)) {
		show()
	}
	return ok
}

const editor = ref<InstanceType<typeof OwnDesignEditor>>()

/** A copy of the chosen template to write CSS for, chosen right away; the template stays as it is. */
async function customize() {
	const d = newDesign(own.value, current.value, t('{name} (customized)', { name: currentName.value }))
	if (await store([...own.value, d])) {
		await choose(d.id)
		await nextTick()
		// the button is gone now
		editor.value?.focus()
	}
}

const picker = ref<HTMLInputElement>()
const importError = ref('')

/** A design from a file, as a new one and chosen right away; nothing that exists is replaced. */
async function importFile() {
	const file = picker.value?.files?.[0]
	if (!file || !cfg.value) {
		return
	}
	importError.value = ''
	const read = file.size > CSS_MAX ? undefined : readDesign(await file.text().catch(() => ''), file.name, templates.value)
	// the same file can be picked again
	picker.value!.value = ''
	if (!read) {
		importError.value = read === null ? t('There is no CSS in this file.') : t('This file is too large. A design can have up to 2 MiB.')
		return
	}
	const d = importedDesign(own.value, read)
	if (await store([...own.value, d])) {
		await choose(d.id)
	} else {
		// said here: the design open below has nothing to do with it
		importError.value = cfg.value.errors.theme_own ?? ''
		delete cfg.value.errors.theme_own
	}
}

/**
 * @param d the changed design
 */
function save(d: OwnDesign) {
	store(own.value.map((x) => (x.id === d.id ? d : x)))
}

/** Deletes the chosen own design; its base takes over, so the look changes as little as possible. */
async function remove() {
	const d = currentOwn.value
	if (d) {
		await choose(d.base)
		if (!cfg.value?.errors.theme_template) {
			await store(own.value.filter((x) => x.id !== d.id))
		}
	}
}

/** Saves the supplement for every design. */
async function saveSupplement() {
	await cfg.value?.set('theme_custom_css', supplement.value, true)
	if (!cfg.value?.errors.theme_custom_css) {
		supplementSaved.value = supplement.value
		show()
	}
}
</script>

<template>
	<div class="nxe-design">
		<NcLoadingIcon v-if="loading" :size="32" />
		<NcNoteCard v-else-if="failed" type="error">
			{{ t('The theme settings could not be loaded.') }}
		</NcNoteCard>
		<template v-else-if="cfg">
			<div class="nxe-designer">
				<Brush :size="24" aria-hidden="true" />
				<div class="nxe-designer__text">
					<strong>{{ t('Make your own design') }}</strong>
					<p>{{ t('Put colours, picture and style together in the designer, save the file and import it here.') }}</p>
					<NcButton
						variant="primary"
						:href="designer"
						target="_blank"
						rel="noopener noreferrer">
						{{ t('Open the designer') }}
						<template #icon>
							<ExternalLink :size="18" />
						</template>
					</NcButton>
				</div>
			</div>
			<div class="nxe-themes" role="radiogroup" :aria-label="t('Theme template')">
				<button
					type="button"
					class="nxe-theme"
					role="radio"
					:aria-checked="current === ''"
					:title="t('Nextcloud default look')"
					@click="choose('')">
					<ThemeThumb :primary="nextcloud.primary" :background="nextcloud.background" plain />
					<span class="nxe-theme__name">{{ t('Nextcloud default') }}</span>
					<Check
						v-if="current === ''"
						:size="18"
						class="nxe-theme__check"
						aria-hidden="true" />
				</button>
				<CustomizeTemplate v-if="current === '' && own.length < OWN_MAX" nextcloud @customize="customize" />
				<template v-for="tpl in templates" :key="tpl.id">
					<button
						type="button"
						class="nxe-theme"
						role="radio"
						:aria-checked="current === tpl.id"
						:title="tpl.description"
						@click="choose(tpl.id)">
						<ThemeThumb :primary="tpl.primary" :background="tpl.background" />
						<span class="nxe-theme__name">{{ tpl.name }}</span>
						<Check
							v-if="current === tpl.id"
							:size="18"
							class="nxe-theme__check"
							aria-hidden="true" />
					</button>
					<CustomizeTemplate v-if="current === tpl.id && own.length < OWN_MAX" @customize="customize" />
				</template>
				<button
					v-for="d in own"
					:key="d.id"
					type="button"
					class="nxe-theme nxe-theme--own"
					role="radio"
					:aria-checked="current === d.id"
					@click="choose(d.id)">
					<ThemeThumb
						:primary="looks.get(d.id)!.primary"
						:background="looks.get(d.id)!.background"
						:rail="looks.get(d.id)!.rail"
						:card="looks.get(d.id)!.card"
						:scene="looks.get(d.id)!.scene"
						:plain="!d.base" />
					<span class="nxe-theme__name">{{ d.name }}</span>
					<Check
						v-if="current === d.id"
						:size="18"
						class="nxe-theme__check"
						aria-hidden="true" />
				</button>
				<button
					v-if="own.length < OWN_MAX"
					type="button"
					class="nxe-theme nxe-theme--import"
					:title="t('A CSS file from the designer or from another Nextcloud')"
					@click="picker?.click()">
					<span class="nxe-theme__plus"><FileUp :size="24" aria-hidden="true" /></span>
					<span class="nxe-theme__name">{{ t('Import design') }}</span>
				</button>
			</div>
			<input
				ref="picker"
				type="file"
				accept=".css,text/css"
				hidden
				@change="importFile">
			<p v-if="importError" class="nxe-setting__error" role="alert">
				{{ importError }}
			</p>
			<p v-if="cfg.errors.theme_template" class="nxe-setting__error" role="alert">
				{{ cfg.errors.theme_template }}
			</p>

			<OwnDesignEditor
				v-if="currentOwn"
				ref="editor"
				:key="currentOwn.id"
				:design="currentOwn"
				:templates="templates"
				:error="cfg.errors.theme_own"
				@save="save"
				@remove="remove" />
			<p v-if="!currentOwn && cfg.errors.theme_own" class="nxe-setting__error" role="alert">
				{{ cfg.errors.theme_own }}
			</p>

			<Toggle
				:modelValue="cfg.values.theme_login === true"
				:label="t('Also on the login page and shared links')"
				:error="cfg.errors.theme_login"
				@update:modelValue="cfg.set('theme_login', $event, true)" />
			<a class="nxe-linkout" :href="theming">{{ t('Colours, logo and background of Nextcloud') }} <ExternalLink :size="14" aria-hidden="true" /></a>

			<details class="nxe-supplement" :open="supplementSaved !== ''">
				<summary>{{ t('Supplement for every design') }}</summary>
				<CssEditor
					id="nxe-css"
					v-model="supplement"
					:dirty="supplement !== supplementSaved"
					:error="cfg.errors.theme_custom_css"
					:saveLabel="t('Save CSS')"
					@save="saveSupplement"
					@discard="supplement = supplementSaved" />
			</details>
		</template>
	</div>
</template>
