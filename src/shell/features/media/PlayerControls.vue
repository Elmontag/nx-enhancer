<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { MediaState } from './protocol'

import { Pause, Play, SkipBack, SkipForward, X } from 'lucide-vue-next'
import { command, endPlayback } from './store'
import { t } from '@/shared/l10n'

/** Buttons of the mini player; on phones "previous" gives way to the title. */
defineProps<{ state: MediaState, short?: boolean }>()
</script>

<template>
	<span class="nxe-player__ctl">
		<button
			v-if="!short && (state.canPrev || state.canNext)"
			type="button"
			:disabled="!state.canPrev"
			:aria-label="t('Previous')"
			@click="command('previoustrack')">
			<SkipBack :size="18" aria-hidden="true" />
		</button>
		<button
			type="button"
			class="nxe-player__main"
			:aria-label="state.playing ? t('Pause') : t('Play')"
			@click="command('toggle')">
			<Pause v-if="state.playing" :size="20" aria-hidden="true" />
			<Play v-else :size="20" aria-hidden="true" />
		</button>
		<button
			v-if="state.canPrev || state.canNext"
			type="button"
			:disabled="!state.canNext"
			:aria-label="t('Next')"
			@click="command('nexttrack')">
			<SkipForward :size="18" aria-hidden="true" />
		</button>
		<button
			type="button"
			class="nxe-player__x"
			:aria-label="t('End playback')"
			:title="t('End playback')"
			@click="endPlayback()">
			<X :size="16" aria-hidden="true" />
		</button>
	</span>
</template>
