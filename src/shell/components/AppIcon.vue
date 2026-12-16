<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { RailApp } from '../state'

import { computed } from 'vue'
import { lineIconFor } from '@/shared/icons'

const props = defineProps<{ app: RailApp, line: boolean, size?: number }>()
const line = computed(() => (props.line ? lineIconFor(props.app.id) : null))
</script>

<template>
	<component
		:is="line"
		v-if="line"
		class="nxe-icon"
		:size="size ?? 20"
		:stroke-width="1.6"
		aria-hidden="true" />
	<span
		v-else
		class="nxe-icon nxe-icon--mask"
		:style="{ '--nxe-icon': app.iconCss ?? 'none', '--nxe-icon-size': (size ?? 20) + 'px' }"
		aria-hidden="true" />
</template>
