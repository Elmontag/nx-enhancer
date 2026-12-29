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
import { CSS_MAX, designerUrl, earlierVersion, importedDesign, newDesign, OWN_MAX, ownDesigns, ownLook, readDesign } from './design'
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
const language = document.documentElement.lang
const designer = designerUrl(language)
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
type FromFile = Omit<OwnDesign, 'id'>
/** A file that looks like a new version of a design that exists: the person decides. */
const question = ref<{ read: FromFile, twin: OwnDesign }>()
const questionBox = ref<HTMLElement>()

/** Reads the picked file; asks first when it may replace a design. */
async function importFile() {
	const file = picker.value?.files?.[0]
	if (!file || !cfg.value) {
		return
	}
	importError.value = ''
	question.value = undefined
	const read = file.size > CSS_MAX ? undefined : readDesign(await file.text().catch(() => ''), file.name, templates.value)
	// the same file can be picked again
	picker.value!.value = ''
	if (!read) {
		importError.value = read === null ? t('There is no CSS in this file.') : t('This file is too large. A design can have up to 2 MiB.')
		return
	}
	const twin = earlierVersion(own.value, read, current.value)
	if (twin) {
		question.value = { read, twin }
		await nextTick()
		questionBox.value?.focus()
	} else {
		await take(read)
	}
}

/**
 * Stores what a file holds and chooses it right away.
 *
 * @param read what the file holds
 * @param twin the design it takes the place of, which keeps its name here; none for a new one
 */
async function take(read: FromFile, twin?: OwnDesign) {
	question.value = undefined
	if (!twin && own.value.length >= OWN_MAX) {
		importError.value = t('There are already {count} own designs. Delete one first.', { count: OWN_MAX })
		return
	}
	const d = twin ? { ...twin, base: read.base, css: read.css } : importedDesign(own.value, read, templates.value)
	if (await store(twin ? own.value.map((x) => (x.id === d.id ? d : x)) : [...own.value, d])) {
		await choose(d.id)
	} else {
		// said here: the design open below has nothing to do with it
		importError.value = cfg.value?.errors.theme_own ?? ''
		delete cfg.value?.errors.theme_own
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
					<div class="nxe-designer__steps">
						<NcButton
							variant="primary"
							:href="designer"
							target="_blank"
							rel="noopener noreferrer">
							<template #icon>
								<ExternalLink :size="18" />
							</template>
							{{ t('Open the designer') }}
						</NcButton>
						<NcButton variant="secondary" :title="t('A CSS file from the designer or from another Nextcloud')" @click="picker?.click()">
							<template #icon>
								<FileUp :size="18" />
							</template>
							{{ t('Import design') }}
						</NcButton>
					</div>
					<div
						v-if="question"
						ref="questionBox"
						class="nxe-designer__question"
						role="group"
						tabindex="-1"
						aria-labelledby="nxe-import-question">
						<p id="nxe-import-question">
							{{ t('You already have “{name}”. Is this file its new version?', { name: question.twin.name }) }}
						</p>
						<div class="nxe-designer__steps">
							<NcButton variant="primary" @click="take(question.read, question.twin)">
								{{ t('Replace') }}
							</NcButton>
							<NcButton v-if="own.length < OWN_MAX" variant="secondary" @click="take(question.read)">
								{{ t('Add as a new design') }}
							</NcButton>
							<NcButton variant="tertiary" @click="question = undefined">
								{{ t('Cancel') }}
							</NcButton>
						</div>
					</div>
					<p v-if="importError" class="nxe-setting__error" role="alert">
						{{ importError }}
					</p>
				</div>
			</div>
			<input
				ref="picker"
				type="file"
				accept=".css,text/css"
				hidden
				@change="importFile">
			<!-- a group, not a radiogroup: what belongs to the chosen card stands right below it -->
			<div class="nxe-themes" role="group" :aria-label="t('Theme template')">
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
				<CustomizeTemplate v-if="current === '' && own.length < OWN_MAX" css @customize="customize" />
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
					<CustomizeTemplate
						v-if="current === tpl.id"
						:designer="designerUrl(language, tpl.id)"
						:css="own.length < OWN_MAX"
						@customize="customize" />
				</template>
				<template v-for="d in own" :key="d.id">
					<button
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
					<OwnDesignEditor
						v-if="current === d.id"
						:ref="(e) => { editor = e as typeof editor }"
						:design="d"
						:templates="templates"
						:error="cfg.errors.theme_own"
						@save="save"
						@remove="remove" />
				</template>
			</div>
			<p v-if="cfg.errors.theme_template" class="nxe-setting__error" role="alert">
				{{ cfg.errors.theme_template }}
			</p>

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
