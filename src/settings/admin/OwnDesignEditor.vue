<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { OwnDesign, Template } from './design'

import { FileDown, Trash2 } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import CssEditor from './CssEditor.vue'
import { designFile, fromDesigner } from './design'
import { t } from '@/shared/l10n'

/**
 * Name and CSS of one own design; saved together, deleted after asking once more. The template
 * beneath is known already and only an advanced matter; for designs of the designer it is fixed.
 */
const props = defineProps<{ design: OwnDesign, templates: Template[], error?: string }>()
const emit = defineEmits<{ (e: 'save', d: OwnDesign): void, (e: 'remove'): void }>()

const draft = ref<OwnDesign>({ ...props.design })
// only when what is saved changes: the list is rebuilt on every answer of the server, and what
// someone is typing must not get lost then
watch(() => JSON.stringify(props.design), () => { draft.value = { ...props.design } })
const dirty = computed(() => (['name', 'base', 'css'] as const).some((k) => (draft.value[k] ?? '') !== (props.design[k] ?? '')) && draft.value.name.trim() !== '')
const asking = ref(false)
// as saved: while someone is typing, the field must not change its place
const designer = computed(() => fromDesigner(props.design.css))
const template = computed(() => props.templates.find((x) => x.id === draft.value.base)?.name)
const nameField = ref<HTMLInputElement>()
defineExpose({ focus: () => nameField.value?.focus() })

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
	<div class="nxe-own">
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
			{{ designer
				? t('Made with the designer. To change it, export the design, open the file in the designer and import the new one here; it can replace this one.')
				: template
					? t('Customized copy of {name}. The template itself stays as it is.', { name: template })
					: t('Your CSS changes Nextcloud\'s own look.') }}
		</p>
		<CssEditor
			:id="'nxe-css-' + design.id"
			v-model="draft.css"
			:dirty="dirty"
			:error="error"
			:folded="designer"
			:saveLabel="t('Save design')"
			@save="emit('save', { ...draft, name: draft.name.trim() })"
			@discard="draft = { ...design }">
			<details v-if="!designer" class="nxe-fold">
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
