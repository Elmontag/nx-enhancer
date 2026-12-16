<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { Shortcut } from '@/shared/types'

import { generateUrl } from '@nextcloud/router'
import { computed, ref, watch } from 'vue'
import { SHORTCUT_ICON } from './icons'
import { cssUrl } from '@/shared/url'

/**
 * Icon of a shortcut: its own picture (shared shortcuts only), in the colour of the rail if
 * wanted, or a line icon. base "admin/": as the administration sees it, whoever it is for.
 */
const props = defineProps<{ shortcut: Pick<Shortcut, 'icon' | 'image' | 'tint'>, size?: number, strokeWidth?: number, base?: '' | 'admin/' }>()

const broken = ref(false)
watch(() => props.shortcut.image, () => { broken.value = false })
const src = computed(() => props.shortcut.image && !broken.value ? generateUrl('/apps/nxenhancer/' + (props.base ?? '') + 'shortcut-icon/{id}', { id: props.shortcut.image }) : null)
</script>

<template>
	<span
		v-if="src && shortcut.tint"
		class="nxe-icon nxe-icon--mask"
		:style="{ '--nxe-icon': cssUrl(src) ?? 'none', '--nxe-icon-size': (size ?? 20) + 'px' }"
		aria-hidden="true" />
	<img
		v-else-if="src"
		class="nxe-icon nxe-icon--img"
		:src="src"
		:style="{ '--nxe-icon-size': (size ?? 20) + 'px' }"
		alt=""
		draggable="false"
		@error="broken = true">
	<component
		:is="SHORTCUT_ICON[shortcut.icon]"
		v-else
		class="nxe-icon"
		:size="size ?? 20"
		:stroke-width="strokeWidth ?? 2"
		aria-hidden="true" />
</template>
