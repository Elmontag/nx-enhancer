<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import { generateUrl } from '@nextcloud/router'
import { Check } from 'lucide-vue-next'
import { ref } from 'vue'
import WidgetBody from '../common/WidgetBody.vue'
import WidgetHead from '../common/WidgetHead.vue'
import { useLoader } from '../common/useLoader'
import { ocs } from '@/shared/api'
import { t } from '@/shared/l10n'

/**
 * Switches the design template of the instance in one click (the same setting as in
 * Administration → Design; the server checks the rights and the template id).
 */
interface Template { id: string, name: string, primary: string, background: string }
const PATH = 'apps/nxenhancer/api/v1/admin/theme'
const { data, loading, error, reload } = useLoader(async () => {
	const d = await ocs<{ values: Record<string, unknown>, templates: Template[] }>('GET', PATH)
	return { current: String(d.values?.theme_template ?? ''), templates: (d.templates ?? []).filter((x) => /^[a-z0-9-]{1,64}$/.test(x.id)) }
})
const busy = ref('')
const failed = ref(false)
const color = (c: string) => (/^#[0-9a-f]{3,8}$/i.test(c) ? c : 'transparent')
/**
 * Activates a template and reloads the page so it shows.
 *
 * @param id template id, '' for none
 */
async function choose(id: string) {
	busy.value = id || 'none'
	failed.value = false
	try {
		await ocs('PUT', PATH, { values: { theme_template: id } })
		window.location.reload()
	} catch {
		failed.value = true
		busy.value = ''
	}
}
</script>

<template>
	<WidgetHead :more="{ label: t('Design'), href: generateUrl('/settings/admin/theming') }" />
	<WidgetBody :loading="loading" :error="error" @retry="reload">
		<div class="nxe-swatches" role="radiogroup" :aria-label="t('Design template')">
			<button
				type="button"
				role="radio"
				class="nxe-swatch"
				:aria-checked="data?.current === ''"
				:disabled="!!busy"
				@click="choose('')">
				<span class="nxe-swatch__c is-none" aria-hidden="true" />
				<span class="nxe-swatch__n">{{ t('Nextcloud') }}</span>
				<Check v-if="data?.current === ''" :size="14" aria-hidden="true" />
			</button>
			<button
				v-for="x in data?.templates ?? []"
				:key="x.id"
				type="button"
				role="radio"
				class="nxe-swatch"
				:aria-checked="data?.current === x.id"
				:disabled="!!busy"
				@click="choose(x.id)">
				<span class="nxe-swatch__c" aria-hidden="true" :style="{ background: `linear-gradient(135deg, ${color(x.background)} 0 50%, ${color(x.primary)} 50% 100%)` }" />
				<span class="nxe-swatch__n">{{ x.name }}</span>
				<Check v-if="data?.current === x.id" :size="14" aria-hidden="true" />
			</button>
		</div>
		<p v-if="failed" class="nxe-error" role="alert">
			{{ t('The design could not be changed.') }}
		</p>
		<p v-else class="nxe-hint">
			{{ t('Custom CSS and the rest of the design are in Administration → Design.') }}
		</p>
	</WidgetBody>
</template>
