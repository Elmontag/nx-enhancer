<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { LogEntry } from './server'

import { generateUrl } from '@nextcloud/router'
import { CircleAlert, TriangleAlert } from 'lucide-vue-next'
import { computed, watch } from 'vue'
import ItemRow from '../common/ItemRow.vue'
import WidgetBody from '../common/WidgetBody.vue'
import WidgetHead from '../common/WidgetHead.vue'
import { hasApp, reportHints } from '../common/context'
import { useLoader } from '../common/useLoader'
import { logEntries, logKey } from './server'
import { locale, n, t } from '@/shared/l10n'

/**
 * Warnings and errors of the last 24 hours, bundled: the same message (numbers, ids and
 * paths left out) is one row with a count. Newest first.
 */
const { data, loading, error, reload } = useLoader<LogEntry[]>(async () => hasApp('logreader') ? (await logEntries()).filter((e) => e.level >= 2) : [], 5 * 60 * 1000)

const bundles = computed(() => {
	const map = new Map<string, { e: LogEntry, count: number }>()
	for (const e of data.value ?? []) {
		const k = e.level + logKey(e.message)
		const b = map.get(k)
		if (b) {
			b.count++
		} else {
			map.set(k, { e, count: 1 })
		}
	}
	return [...map.values()].slice(0, 6)
})
const errors = computed(() => (data.value ?? []).filter((e) => e.level >= 3).length)
const warnings = computed(() => (data.value?.length ?? 0) - errors.value)
watch(errors, (v) => reportHints('nxenhancer-log', v ? 1 : 0), { immediate: true })
const when = (d: Date) => d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })
</script>

<template>
	<WidgetHead
		:count="data?.length ? n('%n error', '%n errors', errors) + ', ' + n('%n warning', '%n warnings', warnings) : ''"
		:short="data?.length ? String(data.length) : ''"
		:more="{ label: t('Log'), href: generateUrl('/settings/admin/logging') }" />
	<WidgetBody :loading="loading" :error="error" @retry="reload">
		<ul v-if="bundles.length" class="nxe-list nxe-list--log">
			<ItemRow
				v-for="b in bundles"
				:key="b.e.level + b.e.message"
				:title="b.e.message"
				:sub="[b.e.app, when(b.e.time), b.count > 1 ? n('%n times', '%n times', b.count) : ''].filter(Boolean).join(' · ')"
				:tone="b.e.level >= 3 ? 'err' : 'warn'"
				:href="generateUrl('/settings/admin/logging')">
				<template #icon>
					<CircleAlert v-if="b.e.level >= 3" :size="18" aria-hidden="true" />
					<TriangleAlert v-else :size="18" aria-hidden="true" />
				</template>
			</ItemRow>
		</ul>
		<p v-else class="nxe-quiet">
			{{ hasApp('logreader') ? t('No warnings or errors in the last 24 hours.') : t('The Logging app is not enabled.') }}
		</p>
	</WidgetBody>
</template>
