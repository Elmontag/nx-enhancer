import { afterEach, describe, expect, it, vi } from 'vitest'
import { refreshable } from '@/shell/features/dashboard/refresh'
import { forgetAll, shared } from '@/widgets/common/sources'

afterEach(() => {
	forgetAll()
	vi.useRealTimers()
})

describe('refresh of other apps\' widgets', () => {
	it('covers every widget with the item API v2, and no others', () => {
		expect(refreshable({
			mail: { id: 'mail', item_api_versions: [1, 2], reload_interval: 0 },
			deck: { id: 'deck', item_api_versions: [1], reload_interval: 0 },
			own: { id: 'nxenhancer-today', item_api_versions: [], reload_interval: 0 },
		})).toEqual(['mail'])
		expect(refreshable(undefined)).toEqual([])
	})
})

describe('answers shared between widgets', () => {
	it('are asked for once at the same time, and again later', async () => {
		vi.useFakeTimers()
		const ask = vi.fn(async () => 1)
		await Promise.all([shared('k', ask), shared('k', ask)])
		expect(ask).toHaveBeenCalledTimes(1)
		vi.advanceTimersByTime(21_000)
		await shared('k', ask)
		expect(ask).toHaveBeenCalledTimes(2)
	})
	it('are forgotten when the person refreshes, and after an error', async () => {
		const ask = vi.fn(async () => 1)
		await shared('k', ask)
		forgetAll()
		await shared('k', ask)
		expect(ask).toHaveBeenCalledTimes(2)
		const fail = vi.fn(async () => { throw new Error('offline') })
		await expect(shared('f', fail)).rejects.toThrow()
		await expect(shared('f', fail)).rejects.toThrow()
		expect(fail).toHaveBeenCalledTimes(2)
	})
})

describe('setup checks', () => {
	it('run once at a time, from the cache, and anew when asked for', async () => {
		const axios = (await import('@nextcloud/axios')).default
		const get = vi.spyOn(axios, 'get').mockResolvedValue({ data: { system: { a: { name: 'Cron', severity: 'success', description: '<b>ok</b> more<br><scr<script>ipt>' } } } })
		const { setupChecks } = await import('@/widgets/admin/server')
		sessionStorage.clear()
		const [one] = await Promise.all([setupChecks(), setupChecks()])
		expect(one).toEqual([{ name: 'Cron', severity: 'success', description: 'ok morescript>' }])
		await setupChecks()
		expect(get).toHaveBeenCalledTimes(1)
		await setupChecks(true)
		expect(get).toHaveBeenCalledTimes(2)
	})
})
