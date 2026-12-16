<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { SaveState } from '../useConfig'

import { Check, CircleAlert, LoaderCircle } from 'lucide-vue-next'
import { t } from '@/shared/l10n'

defineProps<{ state: SaveState }>()
</script>

<template>
	<p class="nxe-save" role="status" aria-live="polite">
		<template v-if="state === 'saving'">
			<LoaderCircle :size="16" class="nxe-spin" aria-hidden="true" /> {{ t('Saving …') }}
		</template>
		<template v-else-if="state === 'saved'">
			<Check :size="16" aria-hidden="true" /> {{ t('Saved') }}
		</template>
		<template v-else-if="state === 'error'">
			<CircleAlert :size="16" aria-hidden="true" /> {{ t('Not saved') }}
		</template>
	</p>
</template>
