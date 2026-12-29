<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import { Pencil } from 'lucide-vue-next'
import NcButton from '@nextcloud/vue/components/NcButton'
import { t } from '@/shared/l10n'

/** Below the chosen template: the way to a copy of it, which the template survives unchanged. */
defineProps<{ nextcloud?: boolean }>()
const emit = defineEmits<{ (e: 'customize'): void }>()
</script>

<template>
	<div class="nxe-customize">
		<NcButton variant="primary" aria-describedby="nxe-customize-hint" @click="emit('customize')">
			<template #icon>
				<Pencil :size="18" />
			</template>
			{{ nextcloud ? t('Customize Nextcloud default') : t('Customize this template') }}
		</NcButton>
		<p id="nxe-customize-hint">
			{{ nextcloud
				? t('Makes a design that changes Nextcloud\'s own look with your CSS.')
				: t('Makes a copy that you change with your own CSS. The template itself stays as it is.') }}
		</p>
	</div>
</template>
