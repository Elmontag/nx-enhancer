<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { About, Credit } from './about'

import { Heart } from 'lucide-vue-next'
import { ref } from 'vue'
import NcDialog from '@nextcloud/vue/components/NcDialog'
import NcLoadingIcon from '@nextcloud/vue/components/NcLoadingIcon'
import { safeHttps } from './about'
import { ocs } from '@/shared/api'
import { t } from '@/shared/l10n'

/**
 * Version, license, source and credits (the notices the AGPL asks of an interface), and for the
 * administration a quiet donation link. Addresses come from the server, checked there and here.
 */
const props = defineProps<{ about: About }>()

const safe = safeHttps
const source = safe(props.about.source)
const donation = safe(props.about.donation?.url)
const open = ref(false)
const credits = ref<Credit[] | null>(null)
const failed = ref(false)

/** Opens the credits; the list is built with the app and loaded on first use. */
async function show() {
	open.value = true
	if (credits.value) {
		return
	}
	try {
		const list: unknown = await ocs<unknown>('GET', 'apps/nxenhancer/api/v1/credits')
		credits.value = (Array.isArray(list) ? list : [])
			.filter((c): c is Credit => typeof c?.name === 'string' && typeof c?.license === 'string')
	} catch {
		failed.value = true
	}
}
</script>

<template>
	<footer class="nxe-about">
		<span>NX Enhancer {{ about.version }}</span>
		<span aria-hidden="true">·</span>
		<a
			v-if="source"
			:href="source"
			target="_blank"
			rel="noopener noreferrer">{{ t('Source code') }}</a>
		<span v-if="source" aria-hidden="true">·</span>
		<button type="button" class="nxe-linkbtn" @click="show">
			{{ t('Licenses and credits') }}
		</button>
		<template v-if="donation">
			<span aria-hidden="true">·</span>
			<a
				:href="donation"
				target="_blank"
				rel="noopener noreferrer"
				class="nxe-about__donate">
				<Heart :size="14" aria-hidden="true" />
				{{ about.donation?.title ? t('Support on {platform}', { platform: about.donation.title }) : t('Support NX Enhancer') }}
			</a>
		</template>

		<NcDialog
			v-if="open"
			:name="t('Licenses and credits')"
			size="normal"
			@closing="open = false">
			<p class="nxe-about__legal">
				{{ t('NX Enhancer is free software under the GNU Affero General Public License, version 3 or later, without any warranty.') }}
				<a
					v-if="source"
					:href="source"
					target="_blank"
					rel="noopener noreferrer">{{ t('Source code') }}</a>
			</p>
			<p class="nxe-about__legal">
				{{ t('It builds on the work of others, with thanks:') }}
			</p>
			<NcLoadingIcon v-if="!credits && !failed" :size="24" />
			<p v-else-if="failed" class="nxe-setting__error">
				{{ t('The list could not be loaded.') }}
			</p>
			<ul v-else class="nxe-credits">
				<li v-for="c in credits" :key="c.name">
					<a
						v-if="safe(c.home)"
						:href="safe(c.home)"
						target="_blank"
						rel="noopener noreferrer">{{ c.name }}</a>
					<span v-else>{{ c.name }}</span>
					<span v-if="c.version" class="nxe-credits__muted">{{ c.version }}</span>
					<span class="nxe-credits__muted">· {{ c.license }}</span>
					<span class="nxe-credits__muted">· © {{ c.by }}</span>
				</li>
			</ul>
		</NcDialog>
	</footer>
</template>
