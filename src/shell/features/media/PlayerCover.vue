<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import { Music } from 'lucide-vue-next'

/** Cover of what plays; with a ring around it that shows the progress. */
defineProps<{ art: string, progress?: number }>()
/** Circumference of the ring (radius 21). */
const ROUND = 131.95
</script>

<template>
	<span class="nxe-cover" :class="{ 'has-ring': progress !== undefined }" aria-hidden="true">
		<svg v-if="progress !== undefined" viewBox="0 0 44 44">
			<circle cx="22" cy="22" r="21" />
			<circle
				v-if="progress > 0"
				cx="22"
				cy="22"
				r="21"
				:stroke-dasharray="progress * ROUND + ' ' + ROUND" />
		</svg>
		<span class="nxe-cover__art">
			<img
				v-if="art"
				:src="art"
				alt=""
				referrerpolicy="same-origin">
			<Music v-else :size="18" />
		</span>
	</span>
</template>
