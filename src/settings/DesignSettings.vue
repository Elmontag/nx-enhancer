<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import { Check, RotateCcw } from 'lucide-vue-next'
import { computed, onMounted, ref } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcLoadingIcon from '@nextcloud/vue/components/NcLoadingIcon'
import NcNoteCard from '@nextcloud/vue/components/NcNoteCard'
import NcSettingsSection from '@nextcloud/vue/components/NcSettingsSection'
import SaveIndicator from './components/SaveIndicator.vue'
import Toggle from './components/Toggle.vue'
import { useConfig } from './useConfig'
import { ocs } from '@/shared/api'
import { n, t } from '@/shared/l10n'

interface Template { id: string, name: string, description: string, primary: string, background: string }
const PATH = 'apps/nxenhancer/api/v1/admin/theme'
const MAX = 2 * 1024 * 1024

const loading = ref(true)
const failed = ref(false)
const templates = ref<Template[]>([])
const cfg = ref<ReturnType<typeof useConfig> | null>(null)
const css = ref('')
const userThemingDisabled = ref(false)
const cssSaved = ref('')

onMounted(async () => {
	try {
		const d = await ocs<{ values: Record<string, unknown>, templates: Template[], userThemingDisabled?: boolean }>('GET', PATH)
		templates.value = (d.templates ?? []).filter((x) => /^[a-z0-9-]{1,64}$/.test(x.id))
		cfg.value = useConfig(PATH, d.values)
		userThemingDisabled.value = d.userThemingDisabled === true
		css.value = cssSaved.value = String(d.values.theme_custom_css ?? '')
	} catch {
		failed.value = true
	} finally {
		loading.value = false
	}
})

const current = computed(() => String(cfg.value?.values.theme_template ?? ''))
const dirty = computed(() => css.value !== cssSaved.value)
const size = computed(() => new TextEncoder().encode(css.value).length)
const color = (c: string) => (/^#[0-9a-f]{3,8}$/i.test(c) ? c : 'transparent')

/**
 *
 * @param id
 */
function choose(id: string) {
	cfg.value?.set('theme_template', id, true)
}
/**
 *
 */
async function saveCss() {
	await cfg.value?.set('theme_custom_css', css.value, true)
	if (!cfg.value?.errors.theme_custom_css) {
		cssSaved.value = css.value
	}
}
</script>

<template>
	<div class="nxe-settings">
		<NcLoadingIcon v-if="loading" :size="32" />
		<NcNoteCard v-else-if="failed" type="error">
			{{ t('The theme settings could not be loaded.') }}
		</NcNoteCard>
		<template v-else-if="cfg">
			<SaveIndicator :state="cfg.state" class="nxe-settings__state" />
			<NcSettingsSection :name="t('Theme template')" :description="t('Templates restyle the whole interface on top of the colors and logo above. Choose none to keep the Nextcloud look.')">
				<div class="nxe-themes" role="radiogroup" :aria-label="t('Theme template')">
					<button
						type="button"
						class="nxe-theme"
						role="radio"
						:aria-checked="current === ''"
						@click="choose('')">
						<span class="nxe-theme__swatch nxe-theme__swatch--none" aria-hidden="true" />
						<span class="nxe-theme__name">{{ t('None') }}</span>
						<span class="nxe-theme__desc">{{ t('Nextcloud default look') }}</span>
						<Check
							v-if="current === ''"
							:size="18"
							class="nxe-theme__check"
							aria-hidden="true" />
					</button>
					<button
						v-for="tpl in templates"
						:key="tpl.id"
						type="button"
						class="nxe-theme"
						role="radio"
						:aria-checked="current === tpl.id"
						@click="choose(tpl.id)">
						<span class="nxe-theme__swatch" :style="{ background: color(tpl.background) }" aria-hidden="true">
							<span :style="{ background: color(tpl.primary) }" />
						</span>
						<span class="nxe-theme__name">{{ tpl.name }}</span>
						<span class="nxe-theme__desc">{{ tpl.description }}</span>
						<Check
							v-if="current === tpl.id"
							:size="18"
							class="nxe-theme__check"
							aria-hidden="true" />
					</button>
				</div>
				<p v-if="cfg.errors.theme_template" class="nxe-setting__error" role="alert">
					{{ cfg.errors.theme_template }}
				</p>
				<Toggle
					:modelValue="cfg.values.theme_login === true"
					:label="t('Also on the login page')"
					:description="t('And on public pages such as shared links. Off: visitors see the Nextcloud look.')"
					:error="cfg.errors.theme_login"
					@update:modelValue="cfg.set('theme_login', $event, true)" />
				<NcNoteCard type="info">
					<p>{{ t('Background: a picture uploaded above or “Remove background image” comes before the scene of the template.') }}</p>
					<p>{{ userThemingDisabled ? t('Personal backgrounds are off, because “Disable user theming” is switched on.') : t('A background people choose for themselves comes first. “Disable user theming” above switches that off.') }}</p>
				</NcNoteCard>
			</NcSettingsSection>

			<NcSettingsSection :name="t('Custom CSS')" :description="t('Added after the template. Use the --theme-* variables of the templates or your own rules.')">
				<label for="nxe-css" class="hidden-visually">{{ t('Custom CSS') }}</label>
				<textarea
					id="nxe-css"
					v-model="css"
					class="nxe-code"
					rows="14"
					spellcheck="false"
					autocapitalize="off"
					:aria-invalid="!!cfg.errors.theme_custom_css"
					@keydown.ctrl.s.prevent="saveCss"
					@keydown.meta.s.prevent="saveCss" />
				<div class="nxe-code__bar">
					<span :class="{ 'nxe-setting__error': size > MAX }">{{ n('%n byte', '%n bytes', size) }} / 2 MiB</span>
					<span class="nxe-grow" />
					<NcButton variant="tertiary" :disabled="!dirty" @click="css = cssSaved">
						<template #icon>
							<RotateCcw :size="16" />
						</template>
						{{ t('Discard changes') }}
					</NcButton>
					<NcButton variant="primary" :disabled="!dirty || size > MAX" @click="saveCss">
						{{ t('Save CSS') }}
					</NcButton>
				</div>
				<p v-if="cfg.errors.theme_custom_css" class="nxe-setting__error" role="alert">
					{{ cfg.errors.theme_custom_css }}
				</p>
				<NcNoteCard type="info">
					{{ t('The CSS is served as a separate stylesheet. It cannot run scripts, and external URLs and @import are rejected.') }}
				</NcNoteCard>
			</NcSettingsSection>
		</template>
	</div>
</template>
