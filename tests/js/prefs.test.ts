/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it, vi } from 'vitest'

const sent = vi.hoisted(() => [] as unknown[])
vi.mock('@/shared/api', () => ({ ocs: (_m: string, _p: string, body: unknown) => { sent.push(body); return Promise.resolve({}) } }))

const { flushPrefs, savePrefs } = await import('@/shared/prefs')

describe('saving settings', () => {
	beforeEach(() => { sent.length = 0 })

	it('sends what waits at once when asked, merged into one request', async () => {
		savePrefs({ capture_kind: 'task' }, 10_000)
		savePrefs({ inbox_seen: 5 }, 10_000)
		await flushPrefs()
		expect(sent).toEqual([{ values: { capture_kind: 'task', inbox_seen: 5 } }])
	})

	it('settles also when nothing waits', async () => {
		await expect(flushPrefs()).resolves.toBeUndefined()
		expect(sent).toEqual([])
	})
})
