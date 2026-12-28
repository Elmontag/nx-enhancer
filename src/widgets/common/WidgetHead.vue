<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import { RefreshCw } from 'lucide-vue-next'
import { inject, onMounted, shallowRef } from 'vue'
import { REFRESH } from './useLoader'
import { t } from '@/shared/l10n'
import { safeUrl } from '@/shared/url'

/**
 * Extras in the card head, next to the title Nextcloud renders: a count (long form, and a
 * short form for narrow cards), tools, a link to the app and – for widgets whose content
 * changes – a refresh button. Falls back to a row of its own.
 */
defineProps<{ count?: string, short?: string, more?: { label: string, href: string } | null }>()
const refresh = inject(REFRESH, null)
const host = inject<HTMLElement | null>('nxeEl', null)
const target = shallowRef<HTMLElement | null>(null)
const inline = shallowRef(false)

onMounted(() => {
	// @nc-compat 34-35: the widget element sits in .panel > .panel--content; the head is .panel--header
	const head = host?.closest('.panel')?.querySelector<HTMLElement>(':scope > .panel--header')
		// in the header of the start page the extras stand next to the widget (dashboard/head.ts)
		?? host?.closest<HTMLElement>('.nxe-hero__slot')
	if (!head) {
		inline.value = true
		return
	}
	let box = head.querySelector<HTMLElement>(':scope > .nxe-ph')
	if (!box) {
		box = document.createElement('div')
		box.className = 'nxe-ph'
		head.appendChild(box)
	}
	box.textContent = ''
	target.value = box
})
const link = (href: string) => safeUrl(href, false) ?? undefined
</script>

<template>
	<Teleport v-if="target || inline" :to="target ?? 'body'" :disabled="inline">
		<span v-if="count" class="nxe-ph__n">
			<span class="nxe-ph__long">{{ count }}</span>
			<span class="nxe-ph__short" aria-hidden="true">{{ short ?? count }}</span>
		</span>
		<span class="nxe-ph__tools"><slot /></span>
		<a v-if="more" class="nxe-ph__more" :href="link(more.href)">{{ more.label }}</a>
		<button
			v-if="refresh"
			type="button"
			class="nxe-refresh"
			:class="{ 'is-busy': refresh.busy.value }"
			:aria-label="t('Refresh')"
			:title="t('Refresh')"
			:aria-busy="refresh.busy.value"
			@click="refresh.run()">
			<RefreshCw :size="16" aria-hidden="true" />
		</button>
	</Teleport>
</template>
