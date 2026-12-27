<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import { generateUrl } from '@nextcloud/router'
import { computed } from 'vue'
import WidgetBody from '../common/WidgetBody.vue'
import WidgetHead from '../common/WidgetHead.vue'
import { uid } from '../common/context'
import { bytes, percent } from '../common/format'
import { useLoader } from '../common/useLoader'
import { dav, encodePath, ocs } from '@/shared/api'
import { t } from '@/shared/l10n'

interface Part { name: string, size: number }
interface Data { used: number, total: number, parts: Part[] }

/** Own storage only: the quota counts the user's own files, shared folders are not theirs. */
const { data, loading, error, reload } = useLoader<Data>(async () => {
	const body = '<d:propfind xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns" xmlns:nc="http://nextcloud.org/ns"><d:prop><d:displayname/><oc:size/><nc:mount-type/><d:resourcetype/></d:prop></d:propfind>'
	const [me, r] = await Promise.all([
		ocs<{ quota?: { used?: number, total?: number, quota?: number } }>('GET', 'cloud/user'),
		dav('PROPFIND', '/files/' + encodePath(uid()) + '/', body, { Depth: '1', 'Content-Type': 'application/xml' }),
	])
	const doc = new DOMParser().parseFromString(r.text, 'application/xml')
	const parts: Part[] = []
	;[...doc.getElementsByTagNameNS('DAV:', 'response')].slice(1).forEach((res) => {
		const mount = res.getElementsByTagNameNS('http://nextcloud.org/ns', 'mount-type')[0]?.textContent ?? ''
		if (mount) {
			return
		}
		const href = decodeURIComponent(res.getElementsByTagNameNS('DAV:', 'href')[0]?.textContent ?? '')
		const name = href.replace(/\/$/, '').split('/').pop() ?? ''
		parts.push({ name, size: Number(res.getElementsByTagNameNS('http://owncloud.org/ns', 'size')[0]?.textContent ?? 0) })
	})
	parts.sort((a, b) => b.size - a.size)
	const used = Number(me?.quota?.used ?? 0)
	const quota = Number(me?.quota?.quota ?? -3)
	return { used, total: quota > 0 ? quota : 0, parts: parts.filter((p) => p.size > 0) }
}, 10 * 60 * 1000, 'storage')

const top = computed(() => (data.value?.parts ?? []).slice(0, 4))
const others = computed(() => (data.value?.parts ?? []).slice(4).reduce((s, p) => s + p.size, 0))
const share = (n: number) => percent(n, data.value?.used || 1)
const level = computed(() => (data.value?.total ? percent(data.value.used, data.value.total) : 0))
</script>

<template>
	<WidgetHead :more="{ label: t('Files'), href: generateUrl('/apps/files/') }" />
	<WidgetBody :loading="loading" :error="error" @retry="reload">
		<div class="nxe-storage">
			<span
				v-if="data?.total"
				class="nxe-track"
				role="progressbar"
				:aria-valuenow="Math.round(level)"
				aria-valuemin="0"
				aria-valuemax="100"
				:aria-label="t('Storage used')">
				<span class="nxe-track__bar is-lead" :class="{ 'is-warn': level >= 90 }" :style="{ width: Math.max(1, level) + '%' }" />
			</span>
			<p class="nxe-meta nxe-wrap" :title="t('Files shared with you do not count')">
				{{ data?.total ? t('{used} of {total}', { used: bytes(data?.used ?? 0), total: bytes(data.total) }) : t('{used} used', { used: bytes(data?.used ?? 0) }) }}<template v-if="top[0]">
					· {{ t('largest folder: {name} {size}', { name: top[0].name, size: bytes(top[0].size) }) }}
				</template>
			</p>
			<ul class="nxe-parts">
				<li v-for="p in top" :key="p.name">
					<a :href="generateUrl('/apps/files/files') + '?dir=/' + encodeURIComponent(p.name)">{{ p.name }}</a>
					<span class="nxe-parts__bar"><span :style="{ width: share(p.size) + '%' }" /></span>
					<span class="nxe-parts__num">{{ bytes(p.size) }}</span>
				</li>
				<li v-if="others > 0">
					<span>{{ t('Other') }}</span>
					<span class="nxe-parts__bar"><span :style="{ width: share(others) + '%' }" /></span>
					<span class="nxe-parts__num">{{ bytes(others) }}</span>
				</li>
			</ul>
		</div>
	</WidgetBody>
</template>
