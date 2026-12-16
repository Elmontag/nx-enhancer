import type { CalEvent } from '@/widgets/common/caldav'

import { expect, describe as group, it } from 'vitest'
import { describe as sky } from '@/shell/features/dashboard/facts'
import { logoLuminance, luminance } from '@/shell/features/logo'
import { dayText } from '@/widgets/common/days'
import { byUrgency, isDueToday, isOverdue } from '@/widgets/tasks/order'
import { ribbon } from '@/widgets/today/ribbon'

const NOW = new Date(2026, 11, 16, 12, 0)
const ev = (h1: number, m1: number, h2: number, m2 = 0, day = 16) => ({ id: `${day}-${h1}:${m1}`, title: 'x', start: new Date(2026, 11, day, h1, m1), end: new Date(2026, 11, 16, h2, m2) }) as CalEvent

group('timeline of today', () => {
	it('runs from 8 to 22 and marks now', () => {
		const r = ribbon([], NOW)
		expect(r.ticks.map((x) => x.h)).toEqual([8, 10, 12, 14, 16, 18, 20, 22])
		expect(r.now).toBeCloseTo(100 * 4 / 14)
		expect(r.lanes).toBe(1)
	})
	it('puts overlapping events into lanes and reuses them', () => {
		const r = ribbon([ev(9, 0, 11), ev(10, 0, 12), ev(13, 0, 14)], NOW)
		expect(r.boxes.map((b) => b.lane)).toEqual([0, 1, 0])
		expect(r.lanes).toBe(2)
		expect(r.boxes.map((b) => b.past)).toEqual([true, true, false])
	})
	it('grows for early events and keeps late and overnight ones inside', () => {
		const r = ribbon([ev(5, 30, 6), ev(22, 0, 1, 0, 15), ev(21, 50, 22)], NOW)
		expect(r.ticks[0]!.h).toBe(0)
		for (const b of r.boxes) {
			expect(b.left).toBeGreaterThanOrEqual(0)
			expect(b.left + b.width).toBeLessThanOrEqual(100.001)
			expect(b.width).toBeGreaterThan(0)
		}
	})
	it('has no line outside its hours', () => {
		expect(ribbon([], new Date(2026, 11, 16, 6, 0)).now).toBeNull()
	})
})

group('tasks', () => {
	it('lists overdue first, then today, then later, last without a date', () => {
		const d = (day: number | null) => ({ due: day === null ? null : new Date(2026, 11, day) })
		expect(byUrgency([d(null), d(20), d(16), d(10), d(14)]).map((x) => x.due?.getDate() ?? null)).toEqual([10, 14, 16, 20, null])
	})
	it('is overdue only from the next day on', () => {
		expect(isOverdue(new Date(2026, 11, 16, 8), NOW)).toBe(false)
		expect(isDueToday(new Date(2026, 11, 16, 8), NOW)).toBe(true)
		expect(isOverdue(new Date(2026, 11, 15, 23, 59), NOW)).toBe(true)
		expect(isOverdue(null, NOW)).toBe(false)
	})
})

group('days in words', () => {
	it('says today, tomorrow and the weekday within a week', () => {
		expect(dayText(new Date(2026, 11, 16, 20), NOW)).toBe('today')
		expect(dayText(new Date(2026, 11, 17, 20), NOW)).toBe('tomorrow')
		expect(dayText(new Date(2026, 11, 18), NOW)).toBe(new Date(2026, 11, 18).toLocaleDateString('en', { weekday: 'long' }))
		expect(dayText(new Date(2026, 11, 23), NOW)).toMatch(/23/)
	})
})

group('weather in words', () => {
	it('knows the symbol codes and leaves out what it does not know', () => {
		expect(sky('clearsky_day')).toEqual({ text: 'sunny', sky: 'sun' })
		expect(sky('clearsky_night')?.sky).toBe('moon')
		expect(sky('lightrainshowersandthunder_day')?.sky).toBe('storm')
		expect(sky('lightsnow')?.sky).toBe('snow')
		expect(sky('heavyrain')?.text).toBe('heavy rain')
		expect(sky('')).toBeNull()
		expect(sky('frogs')).toBeNull()
	})
})

group('logo', () => {
	const px = (...list: number[][]) => new Uint8ClampedArray(list.flat())
	it('measures the visible pixels only', () => {
		expect(luminance([255, 255, 255])).toBeCloseTo(1)
		expect(logoLuminance(px([255, 255, 255, 255], [0, 0, 0, 0]))).toBeCloseTo(1)
	})
	it('leaves pictures without transparency alone', () => {
		expect(logoLuminance(px([255, 255, 255, 255], [255, 255, 255, 255]))).toBeNull()
		expect(logoLuminance(px([0, 0, 0, 0]))).toBeNull()
	})
})
