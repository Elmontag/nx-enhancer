<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import { Send } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import { hasApp } from '../common/context'
import { useLoader } from '../common/useLoader'
import { allUserIds, groupMembers, groups } from './users'
import { ocs } from '@/shared/api'
import { n, t } from '@/shared/l10n'

/**
 * Sends an admin notification to everyone or to a group, through the notifications
 * app's admin API (one request per account; the server checks admin rights).
 */
const { data: groupList } = useLoader<string[]>(() => groups().catch(() => []))
const target = ref('')
const subject = ref('')
const message = ref('')
const phase = ref<'edit' | 'confirm' | 'sending' | 'done' | 'error'>('edit')
const progress = ref({ done: 0, total: 0, failed: 0 })
const valid = computed(() => subject.value.trim().length > 0 && subject.value.length <= 255 && message.value.length <= 4000)

/**
 *
 */
async function send() {
	if (phase.value === 'edit') {
		phase.value = 'confirm'
		return
	}
	phase.value = 'sending'
	try {
		const ids = target.value ? await groupMembers(target.value) : await allUserIds()
		progress.value = { done: 0, total: ids.length, failed: 0 }
		for (const id of ids) {
			try {
				await ocs('POST', `apps/notifications/api/v2/admin_notifications/${encodeURIComponent(id)}`, { shortMessage: subject.value.trim(), longMessage: message.value.trim() })
			} catch {
				progress.value.failed++
			}
			progress.value.done++
		}
		phase.value = 'done'
		subject.value = ''
		message.value = ''
	} catch {
		phase.value = 'error'
	}
}
</script>

<template>
	<form v-if="hasApp('notifications')" class="nxe-form" @submit.prevent="send">
		<label for="nxe-bc-target">{{ t('Recipients') }}</label>
		<select
			id="nxe-bc-target"
			v-model="target"
			class="nxe-input"
			:disabled="phase === 'sending'">
			<option value="">
				{{ t('Everyone') }}
			</option>
			<option v-for="g in groupList ?? []" :key="g" :value="g">
				{{ t('Group: {group}', { group: g }) }}
			</option>
		</select>
		<label for="nxe-bc-subject">{{ t('Subject') }}</label>
		<input
			id="nxe-bc-subject"
			v-model="subject"
			class="nxe-input"
			maxlength="255"
			required
			:disabled="phase === 'sending'"
			@input="phase = 'edit'">
		<label for="nxe-bc-message">{{ t('Message (optional)') }}</label>
		<textarea
			id="nxe-bc-message"
			v-model="message"
			class="nxe-input"
			rows="3"
			maxlength="4000"
			:disabled="phase === 'sending'"
			@input="phase = 'edit'" />
		<div class="nxe-inline">
			<NcButton type="submit" :variant="phase === 'confirm' ? 'error' : 'primary'" :disabled="!valid || phase === 'sending'">
				<template #icon>
					<Send :size="16" aria-hidden="true" />
				</template>
				{{ phase === 'confirm' ? t('Really send?') : t('Send') }}
			</NcButton>
			<NcButton v-if="phase === 'confirm'" variant="tertiary" @click="phase = 'edit'">
				{{ t('Cancel') }}
			</NcButton>
		</div>
		<p class="nxe-hint" aria-live="polite">
			<template v-if="phase === 'sending'">
				{{ t('Sending {done} of {total} …', progress) }}
			</template>
			<template v-else-if="phase === 'done'">
				{{ n('Sent to %n account.', 'Sent to %n accounts.', progress.total - progress.failed) }}
				<span v-if="progress.failed" class="nxe-error">{{ n('%n failed.', '%n failed.', progress.failed) }}</span>
			</template>
			<span v-else-if="phase === 'error'" class="nxe-error">{{ t('Could not load the recipients.') }}</span>
		</p>
	</form>
	<p v-else class="nxe-quiet">
		{{ t('The Notifications app is not enabled.') }}
	</p>
</template>
