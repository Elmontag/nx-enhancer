<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { Account } from './users'

import { generateUrl } from '@nextcloud/router'
import { ChevronRight } from 'lucide-vue-next'
import { computed } from 'vue'
import WidgetBody from '../common/WidgetBody.vue'
import WidgetHead from '../common/WidgetHead.vue'
import { hasApp } from '../common/context'
import { bytes } from '../common/format'
import { useLoader } from '../common/useLoader'
import { serverInfo } from './server'
import { accounts } from './users'
import { n, t } from '@/shared/l10n'

/** Storage of the whole cloud: one stacked bar by account, the largest accounts, quota warnings from 90 %. */
const { data, loading, error, reload } = useLoader(async () => {
	const [list, info] = await Promise.all([accounts(), hasApp('serverinfo') ? serverInfo().catch(() => null) : Promise.resolve(null)])
	return { list: [...list].sort((a: Account, b: Account) => b.used - a.used), free: Number(info?.nextcloud?.system?.freespace ?? -1) }
}, 15 * 60 * 1000)

const used = computed(() => (data.value?.list ?? []).reduce((s, a) => s + Math.max(0, a.used), 0))
const many = computed(() => (data.value?.list.length ?? 0) > 6)
const top = computed(() => (data.value?.list ?? []).slice(0, many.value ? 5 : 6))
const rest = computed(() => (data.value?.list ?? []).slice(top.value.length))
const restUsed = computed(() => rest.value.reduce((s, a) => s + Math.max(0, a.used), 0))
const cap = computed(() => (data.value?.free ?? -1) > 0 ? used.value + data.value!.free : 0)
const share = (v: number) => (cap.value ? v / cap.value : v / Math.max(used.value, 1)) * 100
const max = computed(() => Math.max(1, top.value[0]?.used ?? 1))
const pct = (a: Account) => a.quota > 0 ? Math.round((a.used / a.quota) * 100) : 0
const label = computed(() => t('Storage by account: {list}', { list: top.value.map((a) => a.name + ' ' + bytes(a.used)).join(', ') + (restUsed.value ? ', ' + t('others {size}', { size: bytes(restUsed.value) }) : '') }))
</script>

<template>
	<WidgetHead :count="data ? bytes(used) : ''" :more="{ label: t('Accounts'), href: generateUrl('/settings/users') }" />
	<WidgetBody :loading="loading" :error="error" @retry="reload">
		<p class="nxe-big">
			{{ bytes(used) }} <small>{{ cap ? t('used of {total} · {free} free', { total: bytes(cap), free: bytes(data!.free) }) : t('used') }}</small>
		</p>
		<div class="nxe-stack" role="img" :aria-label="label">
			<span
				v-for="(a, i) in top"
				:key="a.id"
				class="nxe-stack__s"
				:class="{ 'is-lead': i === 0 }"
				:style="{ width: share(a.used) + '%', opacity: i === 0 ? 1 : Math.max(0.35, 0.75 - i * 0.1) }" />
			<span v-if="restUsed" class="nxe-stack__s is-rest" :style="{ width: share(restUsed) + '%' }" />
		</div>
		<h3 class="nxe-sub">
			{{ many ? t('Largest accounts · top 5 of {n}', { n: data?.list.length ?? 0 }) : t('Accounts') }}
		</h3>
		<div class="nxe-stlist">
			<div v-for="a in top" :key="a.id" class="nxe-st">
				<span class="nxe-st__n">{{ a.name }}</span>
				<span class="nxe-meta">{{ bytes(a.used) }}<template v-if="a.quota > 0"> / {{ bytes(a.quota) }}</template><span v-if="pct(a) >= 90" class="nxe-warn"> · {{ pct(a) }} %</span></span>
				<span class="nxe-track"><span class="nxe-track__bar" :class="{ 'is-warn': pct(a) >= 90 }" :style="{ width: Math.max(1, Math.round((a.used / max) * 100)) + '%' }" /></span>
			</div>
			<a v-if="many" class="nxe-st nxe-st--rest" :href="generateUrl('/settings/users')">
				<span class="nxe-st__n">{{ n('%n more account', '%n more accounts', rest.length) }}</span>
				<span class="nxe-meta">{{ t('together {size}', { size: bytes(restUsed) }) }} <ChevronRight :size="14" aria-hidden="true" /></span>
			</a>
		</div>
	</WidgetBody>
</template>
