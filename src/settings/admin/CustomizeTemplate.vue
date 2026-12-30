<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import { Code, ExternalLink } from 'lucide-vue-next'
import NcButton from '@nextcloud/vue/components/NcButton'
import { t } from '@/shared/l10n'

/**
 * Below the chosen template: the two ways to a design of one's own that begins with it, in the
 * designer or with CSS. The template survives both unchanged. The designer does not know the look
 * of Nextcloud itself.
 */
defineProps<{ designer?: string, css: boolean }>()
const emit = defineEmits<{ (e: 'customize'): void }>()
</script>

<template>
	<div class="nxe-customize" role="group" aria-labelledby="nxe-customize-title">
		<strong id="nxe-customize-title">{{ designer ? t('Customize this template') : t('Customize Nextcloud default') }}</strong>
		<p>
			{{ designer
				? t('In the designer you begin with this template and change colours, picture and typeface without CSS. The template itself stays as it is.')
				: t('Makes a design that changes Nextcloud\'s own look with your CSS.') }}
		</p>
		<div class="nxe-customize__ways">
			<NcButton
				v-if="designer"
				variant="secondary"
				:href="designer"
				target="_blank"
				rel="noopener noreferrer">
				<template #icon>
					<ExternalLink :size="18" />
				</template>
				{{ t('Open in the designer') }}
			</NcButton>
			<NcButton v-if="css" :variant="designer ? 'tertiary' : 'secondary'" @click="emit('customize')">
				<template #icon>
					<Code :size="18" />
				</template>
				{{ t('With your own CSS') }}
			</NcButton>
		</div>
	</div>
</template>
