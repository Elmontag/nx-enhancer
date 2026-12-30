<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { Look, Looks } from './design'

/**
 * A small picture of the interface in the colours of a design, by day on the left and by night on
 * the right: rail, header, cards.
 */
defineProps<{ looks: Looks }>()

/**
 * What is not known keeps the colours of the page, which may already wear a design.
 *
 * @param look one half
 */
function style(look: Look) {
	return Object.fromEntries((['primary', 'background', 'rail', 'card', 'scene'] as const)
		.filter((k) => look[k])
		.map((k) => [`--thumb-${k}`, look[k]]))
}
</script>

<template>
	<span class="nxe-thumb" aria-hidden="true">
		<span
			v-for="mode in (['light', 'dark'] as const)"
			:key="mode"
			class="nxe-thumb__look"
			:style="style(looks[mode])">
			<span class="nxe-thumb__rail"><i /><i /><i /></span>
			<span class="nxe-thumb__main">
				<span class="nxe-thumb__hero" />
				<span class="nxe-thumb__cards"><i /><i /><i /></span>
			</span>
		</span>
	</span>
</template>
