<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import { generateUrl } from '@nextcloud/router'
import { Trash2, Upload } from 'lucide-vue-next'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcCheckboxRadioSwitch from '@nextcloud/vue/components/NcCheckboxRadioSwitch'
import { isPlainSvg, MAX_ICON_BYTES } from './shortcutImage'
import { t } from '@/shared/l10n'

/**
 * A picture of one's own as icon of a shared shortcut. The file is only uploaded when the
 * shortcut is saved, so nothing is left on the server when the form is cancelled.
 */
const props = defineProps<{ image?: string, tint: boolean, file: File | null }>()
const emit = defineEmits<{ (e: 'update:file', f: File | null): void, (e: 'update:tint', v: boolean): void, (e: 'remove'): void }>()

const input = ref<HTMLInputElement | null>(null)
const problem = ref('')
const local = ref('')
const src = computed(() => local.value || (props.image ? generateUrl('/apps/nxenhancer/admin/shortcut-icon/{id}', { id: props.image }) : ''))

watch(() => props.file, (f) => {
	if (local.value) {
		URL.revokeObjectURL(local.value)
	}
	local.value = f ? URL.createObjectURL(f) : ''
}, { immediate: true })
onBeforeUnmount(() => local.value && URL.revokeObjectURL(local.value))

/**
 * A file was chosen.
 *
 * @param e change event of the file field
 */
async function choose(e: Event) {
	const el = e.target as HTMLInputElement
	const f = el.files?.[0]
	el.value = ''
	if (!f) {
		return
	}
	if (f.size > MAX_ICON_BYTES) {
		problem.value = t('The file is too large (2 MB at most).')
		return
	}
	problem.value = ''
	emit('update:file', f)
	// black or white drawings would vanish on a rail of the same colour
	emit('update:tint', f.type === 'image/svg+xml' && isPlainSvg(await f.text()))
}
</script>

<template>
	<div class="nxe-ownicon">
		<span v-if="src" class="nxe-ownicon__look" aria-hidden="true">
			<span v-for="look in ['light', 'dark']" :key="look" :class="'is-' + look">
				<span v-if="tint" class="nxe-ownicon__mask" :style="{ '--nxe-icon': `url(&quot;${src}&quot;)` }" />
				<img v-else :src="src" alt="">
			</span>
		</span>
		<div class="nxe-ownicon__do">
			<input
				ref="input"
				class="hidden-visually"
				type="file"
				tabindex="-1"
				accept="image/svg+xml,image/png,image/jpeg,image/webp,image/gif"
				:aria-label="t('Picture file')"
				@change="choose">
			<div class="nxe-actions">
				<NcButton @click="input?.click()">
					<template #icon>
						<Upload :size="16" />
					</template>
					{{ src ? t('Choose another picture …') : t('Upload your own picture …') }}
				</NcButton>
				<NcButton v-if="src" variant="tertiary" @click="emit('remove')">
					<template #icon>
						<Trash2 :size="16" />
					</template>
					{{ t('Remove picture') }}
				</NcButton>
			</div>
			<p class="nxe-setting__desc">
				{{ t('SVG, PNG, JPEG, WebP or GIF. Square pictures look best.') }}
			</p>
			<NcCheckboxRadioSwitch
				v-if="src"
				type="switch"
				:modelValue="tint"
				@update:modelValue="emit('update:tint', $event)">
				{{ t('Show in the color of the rail') }}
			</NcCheckboxRadioSwitch>
			<p v-if="problem" class="nxe-setting__error" role="alert">
				{{ problem }}
			</p>
		</div>
	</div>
</template>
