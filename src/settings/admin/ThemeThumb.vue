<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import { computed } from 'vue'

/**
 * A small picture of the interface in the colours of a design: rail, header, cards.
 * plain: Nextcloud's own look, light rail and cards on the background colour.
 * rail, card, scene: as the design says itself, instead of derived from the background.
 */
const props = defineProps<{ primary: string, background: string, rail?: string, card?: string, scene?: string, plain?: boolean }>()

const hex = (c: string) => (/^#[0-9a-f]{6}$/i.test(c) ? c : '')
/**
 * Relative luminance of a #rrggbb colour (WCAG).
 *
 * @param c colour
 */
function luminance(c: string): number {
	const [r, g, b] = [1, 3, 5].map((i) => {
		const v = parseInt(c.slice(i, i + 2), 16) / 255
		return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
	})
	return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}
const style = computed(() => {
	const bg = hex(props.background)
	const primary = hex(props.primary)
	if (!bg || !primary) {
		// no colours known: drawn from the page, which may already wear a design
		return {}
	}
	const own = {
		...(props.rail && { '--thumb-rail': props.rail }),
		...(props.card && { '--thumb-card': props.card }),
		...(props.scene && { '--thumb-scene': props.scene }),
	}
	if (props.plain) {
		return { '--thumb-bg': bg, '--thumb-rail': '#fff', '--thumb-primary': primary, '--thumb-card': 'rgba(255, 255, 255, .92)', ...own }
	}
	const dark = luminance(bg) < 0.18
	return {
		'--thumb-bg': bg,
		'--thumb-rail': `color-mix(in srgb, ${bg} 70%, black)`,
		'--thumb-primary': primary,
		'--thumb-card': dark ? `color-mix(in srgb, ${bg} 82%, white)` : 'rgba(255, 255, 255, .92)',
		...own,
	}
})
</script>

<template>
	<span class="nxe-thumb" :style="style" aria-hidden="true">
		<span class="nxe-thumb__rail"><i /><i /><i /></span>
		<span class="nxe-thumb__main">
			<span class="nxe-thumb__hero" />
			<span class="nxe-thumb__cards"><i /><i /><i /></span>
		</span>
	</span>
</template>
