<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { PanelInfo } from './panels'

import { imagePath } from '@nextcloud/router'
import { computed } from 'vue'
import { isOurs } from './catalog'
import { cssUrl } from '@/shared/url'

/** Icon of a dashboard widget in the text colour; old widgets only have a CSS class. */
const props = defineProps<{ info: PanelInfo }>()
const url = computed(() => cssUrl(isOurs(props.info.id) ? imagePath('nxenhancer', 'widget-' + props.info.id.slice(11) + '.svg') : props.info.iconUrl))
</script>

<template>
	<span
		v-if="url"
		class="nxe-cust__icon nxe-cust__icon--mask"
		:style="{ '--nxe-icon': url }"
		aria-hidden="true" />
	<span
		v-else
		class="nxe-cust__icon nxe-cust__icon--class"
		:class="info.iconClass"
		aria-hidden="true" />
</template>
