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
import { designFile } from './design'
import { t } from '@/shared/l10n'

/** Name, base template and CSS of one own design; saved together, deleted after asking once more. */
const props = defineProps<{ design: OwnDesign, templates: Template[], error?: string }>()
const emit = defineEmits<{ (e: 'save', d: OwnDesign): void, (e: 'remove'): void }>()

const draft = ref<OwnDesign>({ ...props.design })
// only when what is saved changes: the list is rebuilt on every answer of the server, and what
// someone is typing must not get lost then
watch(() => JSON.stringify(props.design), () => { draft.value = { ...props.design } })
const dirty = computed(() => (['name', 'base', 'css'] as const).some((k) => (draft.value[k] ?? '') !== (props.design[k] ?? '')) && draft.value.name.trim() !== '')
const asking = ref(false)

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
		<div class="nxe-own__row">
			<label class="nxe-own__field">
				<span class="nxe-setting__label">{{ t('Name') }}</span>
				<input
					v-model="draft.name"
					class="nxe-select"
					maxlength="60"
					required>
			</label>
			<label class="nxe-own__field">
				<span class="nxe-setting__label">{{ t('Starts from') }}</span>
				<select v-model="draft.base" class="nxe-select">
					<option value="">{{ t('None') }}</option>
					<option v-for="tpl in templates" :key="tpl.id" :value="tpl.id">{{ tpl.name }}</option>
				</select>
			</label>
		</div>
		<p class="nxe-setting__desc nxe-setting__desc--flush">
			{{ draft.base
				? t('Your CSS takes precedence over this template, and updates of the template still reach this design. Where the template uses !important, your CSS needs it as well.')
				: t('Without a template, your CSS changes Nextcloud\'s own look.') }}
		</p>
		<CssEditor
			:id="'nxe-css-' + design.id"
			v-model="draft.css"
			:dirty="dirty"
			:error="error"
			:saveLabel="t('Save design')"
			@save="emit('save', { ...draft, name: draft.name.trim() })"
			@discard="draft = { ...design }" />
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
