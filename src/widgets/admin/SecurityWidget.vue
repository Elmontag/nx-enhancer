<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import { generateUrl } from '@nextcloud/router'
import { KeyRound, Link, LockKeyhole, Share2 } from 'lucide-vue-next'
import { computed, watch } from 'vue'
import ItemRow from '../common/ItemRow.vue'
import WidgetBody from '../common/WidgetBody.vue'
import WidgetHead from '../common/WidgetHead.vue'
import { hasApp, reportHints } from '../common/context'
import { useLoader } from '../common/useLoader'
import { failedLogins, logEntries, serverInfo, twoFactor } from './server'
import { n, t } from '@/shared/l10n'

/** Failed logins of the last day, public links without password, shares leaving the cloud, 2FA enforcement. */
const { data, loading, error, reload } = useLoader(async () => {
	const [info, tfa, log] = await Promise.all([
		hasApp('serverinfo') ? serverInfo().catch(() => null) : Promise.resolve(null),
		twoFactor().catch(() => null),
		hasApp('logreader') ? logEntries().catch(() => null) : Promise.resolve(null),
	])
	return { shares: info?.nextcloud?.shares ?? null, tfa, failed: log ? failedLogins(log) : null }
}, 15 * 60 * 1000)

interface Row { key: string, title: string, sub: string, tone: 'ok' | 'warn' | 'err', href: string, icon: unknown }
const rows = computed<Row[]>(() => {
	const d = data.value
	const out: Row[] = []
	if (!d) {
		return out
	}
	const logs = generateUrl('/settings/admin/logging')
	const sharing = generateUrl('/settings/admin/sharing')
	if (d.failed) {
		out.push(d.failed.count
			? { key: 'login', title: n('%n failed login', '%n failed logins', d.failed.count), sub: [t('last 24 hours'), n('%n address', '%n addresses', d.failed.addresses), d.failed.top.join(', ')].join(' · '), tone: d.failed.count >= 10 ? 'err' : 'warn', href: logs, icon: KeyRound }
			: { key: 'login', title: t('No failed logins'), sub: t('last 24 hours'), tone: 'ok', href: logs, icon: KeyRound })
	}
	if (d.shares) {
		const links = Number(d.shares.num_shares_link ?? 0)
		const noPw = Number(d.shares.num_shares_link_no_password ?? 0)
		out.push({ key: 'links', title: n('%n public link', '%n public links', links), sub: noPw ? n('%n of them without password', '%n of them without password', noPw) : t('all with password'), tone: noPw ? 'warn' : 'ok', href: sharing, icon: Link })
		const fed = Number(d.shares.num_fed_shares_sent ?? 0)
		const mail = Number(d.shares.num_shares_mail ?? 0)
		if (fed + mail) {
			out.push({ key: 'out', title: n('%n share outside', '%n shares outside', fed + mail), sub: [mail ? n('%n by email', '%n by email', mail) : '', fed ? n('%n to other clouds', '%n to other clouds', fed) : ''].filter(Boolean).join(' · '), tone: 'ok', href: sharing, icon: Share2 })
		}
	}
	if (d.tfa) {
		out.push(d.tfa.enforced
			? { key: 'tfa', title: t('Two-factor login enforced'), sub: d.tfa.groups.length ? t('for {groups}', { groups: d.tfa.groups.join(', ') }) : t('for all accounts'), tone: 'ok', href: generateUrl('/settings/admin/security'), icon: LockKeyhole }
			: { key: 'tfa', title: t('Two-factor login optional'), sub: t('recommended: enforce it for administrators'), tone: 'warn', href: generateUrl('/settings/admin/security'), icon: LockKeyhole })
	}
	return out
})
const hints = computed(() => rows.value.filter((r) => r.tone !== 'ok').length)
watch(hints, (v) => reportHints('nxenhancer-security', v), { immediate: true })
</script>

<template>
	<WidgetHead :count="data ? (hints ? n('%n note', '%n notes', hints) : t('all fine')) : ''" :more="{ label: t('Security'), href: generateUrl('/settings/admin/security') }" />
	<WidgetBody :loading="loading" :error="error" @retry="reload">
		<ul v-if="rows.length" class="nxe-list">
			<ItemRow
				v-for="r in rows"
				:key="r.key"
				:title="r.title"
				:sub="r.sub"
				:href="r.href"
				:tone="r.tone">
				<template #icon>
					<component :is="r.icon" :size="18" aria-hidden="true" />
				</template>
			</ItemRow>
		</ul>
		<p v-else class="nxe-quiet">
			{{ t('Enable the Monitoring and Logging apps for more here.') }}
		</p>
	</WidgetBody>
</template>
