<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import NcButton from '@nextcloud/vue/components/NcButton'
import NcLoadingIcon from '@nextcloud/vue/components/NcLoadingIcon'
import { t } from '@/shared/l10n'

defineProps<{ loading: boolean, error: boolean, empty?: boolean, emptyText?: string }>()
const emit = defineEmits<{ (e: 'retry'): void }>()
</script>

<template>
	<div class="nxe-wb">
		<div v-if="loading" class="nxe-wb__state">
			<NcLoadingIcon :size="28" :name="t('Loading …')" />
		</div>
		<div v-else-if="error" class="nxe-wb__state" role="alert">
			<p>{{ t('Could not load this widget.') }}</p>
			<NcButton variant="secondary" @click="emit('retry')">
				{{ t('Try again') }}
			</NcButton>
		</div>
		<div v-else-if="empty" class="nxe-wb__state nxe-wb__empty">
			<slot name="empty">
				<p>{{ emptyText }}</p>
			</slot>
		</div>
		<slot v-else />
		<slot name="footer" />
	</div>
</template>
