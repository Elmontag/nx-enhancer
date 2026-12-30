<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { OwnDesign, Template } from './design'

import { Check, ExternalLink, FileDown, Trash2 } from 'lucide-vue-next'
import { computed, nextTick, ref, watch } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import CssEditor from './CssEditor.vue'
import { designFile, fromDesigner } from './design'
import { draftOf, keepDraft } from './drafts'
import { t } from '@/shared/l10n'

/**
 * Name and CSS of one own design; saved together, deleted after asking once more. The template
 * beneath is known already and only an advanced matter; for designs of the designer it is fixed.
 * `designer` is the address that opens it there, `arrived` says that a file has just brought it.
 */
const props = defineProps<{ design: OwnDesign, templates: Template[], designer?: string, arrived?: boolean, error?: string }>()
const emit = defineEmits<{ (e: 'save', d: OwnDesign): void, (e: 'remove'): void }>()

const draft = ref<OwnDesign>({ ...(draftOf<OwnDesign>(props.design.id) ?? props.design) })
// only when what is saved changes: the list is rebuilt on every answer of the server, and what
// someone is typing must not get lost then, nor what the server has just refused
watch(() => JSON.stringify(props.design), () => {
	if (!props.error) {
		draft.value = { ...props.design }
	}
})
const changed = computed(() => (['name', 'base', 'css'] as const).some((k) => (draft.value[k] ?? '') !== (props.design[k] ?? '')))
const dirty = computed(() => changed.value && draft.value.name.trim() !== '')
watch([draft, changed], () => keepDraft(props.design.id, changed.value ? { ...draft.value } : undefined), { deep: true, flush: 'sync' })
const asking = ref(false)
// as saved: while someone is typing, the field must not change its place
const made = computed(() => fromDesigner(props.design.css))
const template = computed(() => props.templates.find((x) => x.id === draft.value.base)?.name)
const nameField = ref<HTMLInputElement>()
const root = ref<HTMLElement>()
const notice = ref<HTMLElement>()

/** Brings the design into view, its card first, and what is said about it to screen readers. */
async function present() {
	await nextTick()
	notice.value?.focus({ preventScroll: true })
	root.value?.previousElementSibling?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
}
defineExpose({
	/** Something is typed and not saved. */
	changed,
	/** …and it can be saved as it is. */
	dirty,
	draft,
	discard: () => { draft.value = { ...props.design } },
	focus: () => nameField.value?.focus(),
	present,
})

/** Hands the saved design out as a file, for the designer or another Nextcloud. */
function download() {
	const file = designFile(props.design)
	const a = document.createElement('a')
	a.href = URL.createObjectURL(new Blob([file.text], { type: 'text/css' }))
	a.download = file.name
	a.click()
	setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
</script>

<template>
	<div ref="root" class="nxe-own">
		<p
			v-if="arrived"
			ref="notice"
			class="nxe-own__arrived"
			tabindex="-1">
			<Check :size="18" aria-hidden="true" />
			{{ t('The imported design now applies to everyone.') }}
		</p>
		<label class="nxe-own__field">
			<span class="nxe-setting__label">{{ t('Name') }}</span>
			<input
				ref="nameField"
				v-model="draft.name"
				class="nxe-select"
				maxlength="60"
				required>
		</label>
		<p class="nxe-own__origin">
			{{ made
				? designer
					? t('Made with the designer. Change it there, save the file and import it above; it can replace this design.')
					: t('Made with the designer, with a picture or typeface of your own. To change it, export the design, open the file in the designer and import the new one above; it can replace this design.')
				: template
					? t('Customized copy of {name}. The template itself stays as it is.', { name: template })
					: t('Your CSS changes Nextcloud\'s own look.') }}
		</p>
		<NcButton
			v-if="designer"
			class="nxe-own__designer"
			variant="secondary"
			:href="designer"
			target="_blank"
			rel="noopener noreferrer">
			<template #icon>
				<ExternalLink :size="18" />
			</template>
			{{ t('Edit in the designer') }}
		</NcButton>
		<CssEditor
			:id="'nxe-css-' + design.id"
			v-model="draft.css"
			:dirty="dirty"
			:error="error"
			:folded="made"
			:saveLabel="t('Save design')"
			@save="emit('save', draft)"
			@discard="draft = { ...design }">
			<details v-if="!made" class="nxe-fold">
				<summary>{{ t('Advanced') }}</summary>
				<label class="nxe-own__field">
					<span class="nxe-setting__label">{{ t('Template beneath') }}</span>
					<select v-model="draft.base" class="nxe-select">
						<option value="">{{ t('None') }}</option>
						<option v-for="tpl in templates" :key="tpl.id" :value="tpl.id">{{ tpl.name }}</option>
					</select>
				</label>
				<p class="nxe-setting__desc nxe-setting__desc--flush">
					{{ t('What your CSS does not set comes from this template, with its updates. Where the template uses !important, your CSS needs it as well.') }}
				</p>
			</details>
		</CssEditor>
		<div class="nxe-own__remove">
			<NcButton
				v-if="!asking"
				variant="tertiary"
				:disabled="dirty || !design.css"
				:title="dirty ? t('Save the design first') : undefined"
				@click="download">
				<template #icon>
					<FileDown :size="16" />
				</template>
				{{ t('Export design') }}
			</NcButton>
			<NcButton v-if="!asking" variant="tertiary" @click="asking = true">
				<template #icon>
					<Trash2 :size="16" />
				</template>
				{{ t('Delete design') }}
			</NcButton>
			<template v-else>
				<NcButton variant="error" @click="emit('remove')">
					{{ t('Delete “{name}”', { name: design.name }) }}
				</NcButton>
				<NcButton variant="tertiary" @click="asking = false">
					{{ t('Cancel') }}
				</NcButton>
			</template>
		</div>
	</div>
</template>
