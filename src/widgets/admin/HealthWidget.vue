<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { ServerInfo, SetupCheck } from './server'

import { generateUrl } from '@nextcloud/router'
import { ChevronDown, CircleAlert, CircleCheck, RefreshCw } from 'lucide-vue-next'
import { computed, watch } from 'vue'
import ItemRow from '../common/ItemRow.vue'
import WidgetBody from '../common/WidgetBody.vue'
import WidgetHead from '../common/WidgetHead.vue'
import { hasApp, reportHints } from '../common/context'
import { bytes } from '../common/format'
import { useLoader } from '../common/useLoader'
import { serverInfo, setupChecks } from './server'
import { n, t } from '@/shared/l10n'

/** State of the instance: version and updates, background jobs, setup warnings; details on demand. */
interface Data { info: ServerInfo | null, checks: SetupCheck[] | null, checking: boolean }
const { data, loading, error, reload } = useLoader<Data>(async (fresh, show) => {
	const running = setupChecks(fresh).catch(() => null)
	const before = data.value?.checks ?? null
	const info = hasApp('serverinfo') ? await serverInfo().catch(() => null) : null
	// versions are there at once, the checks can take most of a minute
	show({ info, checks: before, checking: !before })
	return { info, checks: await running, checking: false }
}, 15 * 60 * 1000)

interface Row { title: string, sub: string, tone: 'ok' | 'warn' | 'err', href: string, icon: 'ok' | 'alert' | 'update' }
const rows = computed<Row[]>(() => {
	const out: Row[] = []
	const sys = data.value?.info?.nextcloud?.system
	if (sys) {
		const up = sys.update ?? {}
		out.push(up.available
			? { title: 'Nextcloud ' + sys.version, sub: t('Update available: {version}', { version: String(up.available_version ?? '') }), tone: 'warn', href: generateUrl('/settings/admin/overview'), icon: 'update' }
			: { title: 'Nextcloud ' + sys.version, sub: t('up to date'), tone: 'ok', href: generateUrl('/settings/admin/overview'), icon: 'ok' })
		const updates = Number(sys.apps?.num_updates_available ?? 0)
		const names = Array.isArray(sys.apps?.app_updates) ? sys.apps.app_updates : Object.keys(sys.apps?.app_updates ?? {})
		out.push(updates
			? { title: n('%n app update', '%n app updates', updates), sub: names.slice(0, 3).join(', '), tone: 'warn', href: generateUrl('/settings/apps/updates'), icon: 'update' }
			: { title: t('Apps'), sub: t('all up to date'), tone: 'ok', href: generateUrl('/settings/apps'), icon: 'ok' })
	}
	const checks = data.value?.checks
	if (checks) {
		const cron = checks.find((c) => /background|cron|hintergrund/i.test(c.name))
		if (cron) {
			out.push({ title: cron.severity === 'success' ? t('Background jobs') : cron.name, sub: cron.description.slice(0, 90), tone: cron.severity === 'success' ? 'ok' : 'warn', href: generateUrl('/settings/admin'), icon: cron.severity === 'success' ? 'ok' : 'alert' })
		}
		const bad = checks.filter((c) => c.severity === 'error' || c.severity === 'warning')
		const err = bad.filter((c) => c.severity === 'error')
		out.push(bad.length
			? { title: n('%n setup warning', '%n setup warnings', bad.length), sub: (err[0] ?? bad[0])!.name, tone: err.length ? 'err' : 'warn', href: generateUrl('/settings/admin/overview'), icon: 'alert' }
			: { title: t('Setup'), sub: t('no warnings'), tone: 'ok', href: generateUrl('/settings/admin/overview'), icon: 'ok' })
	}
	return out
})
const hints = computed(() => rows.value.filter((r) => r.tone !== 'ok').length)
watch(hints, (v) => reportHints('nxenhancer-health', v), { immediate: true })

const details = computed(() => {
	const d = data.value?.info
	if (!d) {
		return []
	}
	const s = d.nextcloud?.system ?? {}
	const php = d.server?.php ?? {}
	const db = d.server?.database ?? {}
	return [
		['PHP', [php.version, php.memory_limit ? bytes(Number(php.memory_limit)) : ''].filter(Boolean).join(' · ')],
		[t('Database'), [db.type, db.size ? bytes(Number(db.size)) : ''].filter(Boolean).join(' · ')],
		[t('Upload limit'), php.upload_max_filesize ? bytes(Number(php.upload_max_filesize)) : ''],
		[t('Cache'), String(s['memcache.local'] ?? '').replace(/^.*\\/, '')],
		[t('Apps'), s.apps?.num_installed ? n('%n installed', '%n installed', Number(s.apps.num_installed)) : ''],
		[t('Free disk space'), Number(s.freespace) >= 0 ? bytes(Number(s.freespace)) : ''],
		[t('Active today'), String(d.activeUsers?.last24hours ?? '')],
	].filter(([, v]) => v) as Array<[string, string]>
})
</script>

<template>
	<WidgetHead :count="data && !data.checking ? (hints ? n('%n note', '%n notes', hints) : t('all fine')) : ''" :more="{ label: t('Overview'), href: generateUrl('/settings/admin/overview') }" />
	<WidgetBody :loading="loading" :error="error" @retry="reload">
		<ul v-if="rows.length" class="nxe-list">
			<ItemRow
				v-for="r in rows"
				:key="r.title"
				:title="r.title"
				:sub="r.sub"
				:href="r.href"
				:tone="r.tone">
				<template #icon>
					<RefreshCw v-if="r.icon === 'update'" :size="18" aria-hidden="true" />
					<CircleAlert v-else-if="r.icon === 'alert'" :size="18" aria-hidden="true" />
					<CircleCheck v-else :size="18" aria-hidden="true" />
				</template>
			</ItemRow>
		</ul>
		<p v-if="data?.checking" class="nxe-quiet" role="status">
			{{ t('Checking the setup …') }}
		</p>
		<p v-else-if="!rows.length" class="nxe-quiet">
			{{ t('No state information available.') }}
		</p>
		<details v-if="details.length" class="nxe-details">
			<summary><ChevronDown :size="14" aria-hidden="true" /> {{ t('System details') }}</summary>
			<div class="nxe-kv">
				<div v-for="[k, v] in details" :key="k">
					<span>{{ k }}</span><span>{{ v }}</span>
				</div>
			</div>
		</details>
	</WidgetBody>
</template>
