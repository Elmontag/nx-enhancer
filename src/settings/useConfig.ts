/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { reactive, ref } from 'vue'
import { ocs } from '@/shared/api'
import { t } from '@/shared/l10n'

export type Values = Record<string, unknown>
export type SaveState = 'idle' | 'saving' | 'saved' | 'error'

/**
 * Settings of one scope, saved key by key right after a change (no "Save" button):
 * - a short delay merges quick changes (typing, several toggles)
 * - the server validates everything; on error the old value comes back and the
 *   message is shown at the setting
 *
 * @param path
 * @param initial
 * @param delay
 */
export function useConfig(path: string, initial: Values, delay = 500) {
	const values = reactive<Values>({ ...initial })
	const saved: Values = { ...initial }
	const state = ref<SaveState>('idle')
	const errors = reactive<Record<string, string>>({})
	let pending: Values = {}
	let timer: ReturnType<typeof setTimeout> | undefined

	/**
	 *
	 */
	async function flush(): Promise<void> {
		const patch = pending
		pending = {}
		if (!Object.keys(patch).length) {
			return
		}
		state.value = 'saving'
		try {
			const res = await ocs<{ values?: Values }>('PUT', path, { values: patch })
			for (const k of Object.keys(patch)) {
				delete errors[k]
			}
			Object.assign(saved, res?.values ?? patch)
			Object.assign(values, res?.values ?? {})
			state.value = 'saved'
		} catch (e: unknown) {
			const data = (e as { response?: { data?: { ocs?: { data?: { key?: string, message?: string } } } } }).response?.data?.ocs?.data
			const key = data?.key && data.key in patch ? data.key : Object.keys(patch)[0]!
			errors[key] = data?.message || t('Could not save this setting.')
			for (const k of Object.keys(patch)) {
				values[k] = saved[k]
			}
			state.value = 'error'
		}
	}

	/**
	 *
	 * @param key
	 * @param value
	 * @param now
	 */
	function set(key: string, value: unknown, now = false): Promise<void> {
		values[key] = value
		pending[key] = value
		clearTimeout(timer)
		if (now) {
			return flush()
		}
		return new Promise((resolve) => {
			timer = setTimeout(() => flush().then(resolve), delay)
		})
	}

	return { values, errors, state, set, flush }
}
