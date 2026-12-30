<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { Favorite } from '../common/sources'

import { generateUrl } from '@nextcloud/router'
import { File, FileSpreadsheet, FileText, Folder, Image, Music, Presentation } from 'lucide-vue-next'
import { computed } from 'vue'
import WidgetBody from '../common/WidgetBody.vue'
import WidgetHead from '../common/WidgetHead.vue'
import { favorites } from '../common/sources'
import { useLoader } from '../common/useLoader'
import { locale, n, t } from '@/shared/l10n'

/** Starred files and folders as tiles; folders show how many items they hold. */
const { data, loading, error, reload } = useLoader<Favorite[]>(favorites, 10 * 60 * 1000, 'favorites')
const items = computed(() => (data.value ?? []).slice(0, 6))
const dirs = computed(() => (data.value ?? []).filter((f) => f.dir).length)
const count = computed(() => !data.value?.length ? '' : dirs.value === data.value.length ? n('%n folder', '%n folders', dirs.value) : n('%n item', '%n items', data.value.length))
const icon = (f: Favorite) => f.dir ? Folder : /^image\//.test(f.mime) ? Image : /^audio\//.test(f.mime) ? Music : /sheet|excel|csv/.test(f.mime) ? FileSpreadsheet : /presentation|powerpoint/.test(f.mime) ? Presentation : /text|document|word|pdf/.test(f.mime) ? FileText : File
</script>

<template>
	<WidgetHead :count="count" :more="{ label: t('All'), href: generateUrl('/apps/files/favorites') }" />
	<WidgetBody :loading="loading" :error="error" @retry="reload">
		<div v-if="items.length" class="nxe-tiles">
			<a
				v-for="f in items"
				:key="f.id"
				class="nxe-fav"
				:href="f.href"
				:title="f.path">
				<component :is="icon(f)" :size="18" aria-hidden="true" />
				<span class="nxe-fav__t">{{ f.name }}</span>
				<span v-if="f.dir && f.count" class="nxe-src">{{ f.count.toLocaleString(locale()) }}</span>
			</a>
		</div>
		<p v-else class="nxe-quiet">
			{{ t('Star files and folders in Files to find them here.') }}
		</p>
	</WidgetBody>
</template>
