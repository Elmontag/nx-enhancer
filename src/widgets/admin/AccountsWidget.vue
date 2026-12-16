<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { Account } from './users'

import { generateUrl } from '@nextcloud/router'
import { computed } from 'vue'
import WidgetBody from '../common/WidgetBody.vue'
import WidgetHead from '../common/WidgetHead.vue'
import { percent } from '../common/format'
import { useLoader } from '../common/useLoader'
import { accounts } from './users'
import { n, t } from '@/shared/l10n'

const { data, loading, error, reload } = useLoader<Account[]>(() => accounts(), 10 * 60 * 1000)

// Distribution instead of a list: scales to many accounts
const DAY = 86400000
const buckets = computed(() => {
	const now = Date.now()
	const list = data.value ?? []
	const since = (a: Account) => a.lastLogin ? now - a.lastLogin : Infinity
	const b = [
		{ label: t('today'), n: list.filter((a) => since(a) < DAY).length },
		{ label: t('this week'), n: list.filter((a) => since(a) >= DAY && since(a) < 7 * DAY).length },
		{ label: t('this month'), n: list.filter((a) => since(a) >= 7 * DAY && since(a) < 30 * DAY).length },
		{ label: t('longer ago'), n: list.filter((a) => a.lastLogin && since(a) >= 30 * DAY).length },
		{ label: t('never'), n: list.filter((a) => !a.lastLogin).length },
	]
	return b
})
const max = computed(() => Math.max(1, ...buckets.value.map((b) => b.n)))
const active = computed(() => buckets.value[0]!.n + buckets.value[1]!.n)
const disabled = computed(() => (data.value ?? []).filter((a) => !a.enabled).length)
const nearFull = computed(() => (data.value ?? []).filter((a) => a.quota > 0 && percent(a.used, a.quota) >= 90).length)
</script>

<template>
	<WidgetHead :count="data ? n('%n account', '%n accounts', data.length) : ''" :more="{ label: t('Manage'), href: generateUrl('/settings/users') }" />
	<WidgetBody :loading="loading" :error="error" @retry="reload">
		<div class="nxe-kpis">
			<div><b>{{ data?.length ?? 0 }}</b><span>{{ t('Accounts') }}</span></div>
			<div><b>{{ active }}</b><span>{{ t('Active this week') }}</span></div>
			<div><b>{{ disabled }}</b><span>{{ t('Disabled') }}</span></div>
			<div><b :class="{ 'nxe-warn': nearFull }">{{ nearFull }}</b><span>{{ t('Storage almost full') }}</span></div>
		</div>
		<h3 class="nxe-sub">
			{{ t('Last login') }}
		</h3>
		<div class="nxe-stlist">
			<div v-for="b in buckets" :key="b.label" class="nxe-st">
				<span class="nxe-st__n">{{ b.label }}</span>
				<span class="nxe-meta">{{ b.n }}</span>
				<span class="nxe-track"><span class="nxe-track__bar" :style="{ width: (b.n ? Math.max(2, (b.n / max) * 100) : 0) + '%' }" /></span>
			</div>
		</div>
	</WidgetBody>
</template>
