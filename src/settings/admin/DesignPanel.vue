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
import NcDialog from '@nextcloud/vue/components/NcDialog'
import NcLoadingIcon from '@nextcloud/vue/components/NcLoadingIcon'
import NcNoteCard from '@nextcloud/vue/components/NcNoteCard'
import Toggle from '../components/Toggle.vue'
import CssEditor from './CssEditor.vue'
import CustomizeTemplate from './CustomizeTemplate.vue'
import OwnDesignEditor from './OwnDesignEditor.vue'
import ThemeThumb from './ThemeThumb.vue'
import { useConfig } from '../useConfig'
import { CSS_MAX, designerEditUrl, designerUrl, earlierVersion, importedDesign, newDesign, OWN_MAX, ownDesigns, ownLooks, plainLooks, readDesign } from './design'
import { draftOf, keepDraft } from './drafts'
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
		supplementSaved.value = String(d.values.theme_custom_css ?? '')
		supplement.value = draftOf<string>('supplement') ?? supplementSaved.value
	} catch {
		failed.value = true
	} finally {
		loading.value = false
	}
})

watch([supplement, supplementSaved], ([typed, saved]) => keepDraft('supplement', typed === saved ? undefined : typed))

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
const looks = computed(() => new Map(own.value.map((d) => [d.id, ownLooks(d, templates.value, nextcloud.value)])))
const editUrls = computed(() => new Map(own.value.map((d) => [d.id, designerEditUrl(language, d)])))
const editor = ref<InstanceType<typeof OwnDesignEditor>>()
/** The design a file has just brought, until another one is chosen. */
const arrived = ref('')
/** Asks about the unsaved changes of the open design; what to do afterwards. */
const asking = ref(false)
const unsaved = ref({ name: '', then: () => {} })

/**
 * Goes on right away, or asks first when the open design has unsaved changes.
 *
 * @param then what takes the open design off the page
 */
function leave(then: () => void) {
	if (editor.value?.changed) {
		unsaved.value = { name: currentName.value, then }
		asking.value = true
	} else {
		then()
	}
}

/**
 * The answer: saves or drops the changes, then goes on. What the server refuses stays open.
 *
 * @param keep whether to save them
 */
async function decide(keep: boolean) {
	if (keep && !await save(editor.value!.draft)) {
		return
	}
	editor.value?.discard()
	unsaved.value.then()
}
/** As buttons of the dialog, which then closes itself; taken away while it fades in, it fails. */
const answers = computed(() => [
	{ label: t('Cancel') },
	{ label: t('Discard'), variant: 'secondary' as const, callback: () => { decide(false) } },
	{ label: t('Save'), variant: 'primary' as const, disabled: !editor.value?.dirty, callback: () => { decide(true) } },
])

/**
 * @param id template or own design, '' for none
 */
async function choose(id: string) {
	arrived.value = ''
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
		leave(() => take(read))
	}
}

/**
 * The answer to the question whether a file is a new version.
 *
 * @param replace whether it takes the place of the design that exists
 */
function answer(replace: boolean) {
	const { read, twin } = question.value!
	leave(() => take(read, replace ? twin : undefined))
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
		editor.value?.discard()
		await choose(d.id)
		if (current.value === d.id) {
			arrived.value = d.id
			await nextTick()
			editor.value?.present()
		}
	} else {
		// said here: the design open below has nothing to do with it
		importError.value = cfg.value?.errors.theme_own ?? ''
		delete cfg.value?.errors.theme_own
	}
}

/**
 * @param d the changed design
 */
function save(d: OwnDesign): Promise<boolean> {
	const named = { ...d, name: d.name.trim() }
	return store(own.value.map((x) => (x.id === d.id ? named : x)))
}

/** Deletes the chosen own design; its base takes over, so the look changes as little as possible. */
async function remove() {
	const d = currentOwn.value
	if (d) {
		editor.value?.discard()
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
							<NcButton variant="primary" @click="answer(true)">
								{{ t('Replace') }}
							</NcButton>
							<NcButton v-if="own.length < OWN_MAX" variant="secondary" @click="answer(false)">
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
			<p id="nxe-themes-hint" class="nxe-themes__hint">
				{{ t('The design you choose applies to everyone right away.') }}
			</p>
			<!-- a group, not a radiogroup: what belongs to the chosen card stands right below it -->
			<div
				class="nxe-themes"
				role="group"
				:aria-label="t('Theme template')"
				aria-describedby="nxe-themes-hint">
				<button
					type="button"
					class="nxe-theme"
					role="radio"
					:aria-checked="current === ''"
					:title="t('Nextcloud default look')"
					@click="leave(() => choose(''))">
					<ThemeThumb :looks="plainLooks(nextcloud)" />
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
						@click="leave(() => choose(tpl.id))">
						<ThemeThumb :looks="tpl" />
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
						@click="current !== d.id && leave(() => choose(d.id))">
						<ThemeThumb :looks="looks.get(d.id)!" />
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
						:designer="editUrls.get(d.id)"
						:arrived="arrived === d.id"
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

			<NcDialog
				v-model:open="asking"
				:name="t('Save changes?')"
				:message="t('Your changes to “{name}” are not saved yet.', { name: unsaved.name })"
				size="small"
				:buttons="answers" />
		</template>
	</div>
</template>
