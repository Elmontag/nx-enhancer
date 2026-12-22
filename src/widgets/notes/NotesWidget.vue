<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { WidgetItem } from '../common/sources'

import { generateUrl } from '@nextcloud/router'
import { Plus } from 'lucide-vue-next'
import ItemRow from '../common/ItemRow.vue'
import WidgetBody from '../common/WidgetBody.vue'
import WidgetHead from '../common/WidgetHead.vue'
import { widgetItems } from '../common/sources'
import { useLoader } from '../common/useLoader'
import { n, t } from '@/shared/l10n'

/** The latest notes, from the Notes app's own dashboard items. */
const { data, loading, error, reload } = useLoader<WidgetItem[]>(() => widgetItems('notes', 4), 10 * 60 * 1000, 'notes')
</script>

<template>
	<WidgetHead :count="data?.length ? n('%n note', '%n notes', data.length) : ''" :more="{ label: t('All'), href: generateUrl('/apps/notes/') }">
		<a
			class="nxe-ph__add"
			:href="generateUrl('/apps/notes/new')"
			:aria-label="t('New note')"
			:title="t('New note')">
			<Plus :size="16" aria-hidden="true" />
		</a>
	</WidgetHead>
	<WidgetBody :loading="loading" :error="error" @retry="reload">
		<ul v-if="data?.length" class="nxe-list nxe-list--text">
			<ItemRow
				v-for="x in data"
				:key="x.id + x.title"
				plain
				:title="x.title"
				:sub="x.sub"
				:href="x.href" />
		</ul>
		<p v-else class="nxe-quiet">
			{{ t('No notes yet') }}
		</p>
	</WidgetBody>
</template>
