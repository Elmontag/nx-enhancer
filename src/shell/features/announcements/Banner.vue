<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { Announcement } from '@/shared/types'

import { ChevronLeft, ChevronRight, Info, OctagonAlert, TriangleAlert, X } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { t } from '@/shared/l10n'
import { savePrefs } from '@/shared/prefs'
import { isExternal, safeUrl } from '@/shared/url'

/**
 * Messages from the administration, across all apps. Critical ones stay until they
 * expire; others can be dismissed once per person (stored in their own settings).
 */
const props = defineProps<{ items: Announcement[], dismissed: string[] }>()
const gone = ref(new Set(props.dismissed))
const list = computed(() => props.items.filter((a) => !gone.value.has(a.id)))
const i = ref(0)
const cur = computed(() => list.value[Math.min(i.value, list.value.length - 1)])
const link = computed(() => (cur.value?.link ? safeUrl(cur.value.link, false) : null))
const external = computed(() => !!link.value && isExternal(link.value))
const icon = computed(() => ({ info: Info, warning: TriangleAlert, critical: OctagonAlert }[cur.value?.level ?? 'info']))

/**
 *
 */
function dismiss() {
	const a = cur.value
	if (!a?.dismissible) {
		return
	}
	gone.value = new Set([...gone.value, a.id])
	// Only ids that still exist are kept, so the list never grows without limit
	const known = new Set(props.items.map((x) => x.id))
	savePrefs({ dismissed_announcements: [...gone.value].filter((id) => known.has(id) || props.dismissed.includes(id)).slice(-100) }, 0).catch(() => undefined)
	i.value = Math.max(0, Math.min(i.value, list.value.length - 1))
}
</script>

<template>
	<section
		v-if="cur"
		class="nxe-ann"
		:class="'is-' + cur.level"
		:role="cur.level === 'critical' ? 'alert' : 'status'"
		:aria-label="t('Announcement')">
		<component
			:is="icon"
			:size="20"
			class="nxe-ann__icon"
			aria-hidden="true" />
		<div class="nxe-ann__text">
			<strong class="nxe-ann__title">{{ cur.title }}</strong>
			<span v-if="cur.body" class="nxe-ann__body">{{ cur.body }}</span>
			<a
				v-if="link"
				class="nxe-ann__link"
				:href="link"
				:target="external ? '_blank' : undefined"
				:rel="external ? 'noopener noreferrer' : undefined">{{ t('More') }}</a>
		</div>
		<div v-if="list.length > 1" class="nxe-ann__pager">
			<button
				type="button"
				:disabled="i === 0"
				:aria-label="t('Previous announcement')"
				@click="i--">
				<ChevronLeft :size="16" aria-hidden="true" />
			</button>
			<span>{{ t('{n} of {total}', { n: Math.min(i, list.length - 1) + 1, total: list.length }) }}</span>
			<button
				type="button"
				:disabled="i >= list.length - 1"
				:aria-label="t('Next announcement')"
				@click="i++">
				<ChevronRight :size="16" aria-hidden="true" />
			</button>
		</div>
		<button
			v-if="cur.dismissible"
			type="button"
			class="nxe-ann__x"
			:aria-label="t('Dismiss announcement')"
			@click="dismiss">
			<X :size="18" aria-hidden="true" />
		</button>
	</section>
</template>
