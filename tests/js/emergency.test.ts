/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * The emergency switch ?nxe=off: lasting only where people may switch the interface off
 * for themselves (and for administrators), else for one page view.
 */

import { beforeEach, describe, expect, it } from 'vitest'
import { emergencySwitch, OFF_KEY } from '../../src/shell/features/emergency'

describe('emergencySwitch', () => {
	beforeEach(() => localStorage.clear())

	it('where people may switch off: ?nxe=off lasts in this browser until ?nxe=on', () => {
		expect(emergencySwitch('?nxe=off', localStorage, true)).toBe(true)
		expect(emergencySwitch('', localStorage, true)).toBe(true)
		expect(emergencySwitch('?nxe=on', localStorage, true)).toBe(false)
		expect(emergencySwitch('', localStorage, true)).toBe(false)
		expect(localStorage.getItem(OFF_KEY)).toBeNull()
	})

	it('where they may not: ?nxe=off counts for this page view only and is not stored', () => {
		expect(emergencySwitch('?nxe=off', localStorage, false)).toBe(true)
		expect(localStorage.getItem(OFF_KEY)).toBeNull()
		expect(emergencySwitch('', localStorage, false)).toBe(false)
	})

	it('a switch stored before the administration forbade it no longer counts and is removed', () => {
		localStorage.setItem(OFF_KEY, '1')
		expect(emergencySwitch('', localStorage, false)).toBe(false)
		expect(localStorage.getItem(OFF_KEY)).toBeNull()
	})

	it('other parameters and other values change nothing', () => {
		expect(emergencySwitch('?dir=/&nxe=maybe', localStorage, true)).toBe(false)
		expect(emergencySwitch('?file=nxe=off', localStorage, true)).toBe(false)
		expect(localStorage.getItem(OFF_KEY)).toBeNull()
	})

	it('without storage only the address decides', () => {
		expect(emergencySwitch('?nxe=off', null, true)).toBe(true)
		expect(emergencySwitch('', null, true)).toBe(false)
		const broken = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') }, removeItem: () => { throw new Error('blocked') } } as unknown as Storage
		expect(emergencySwitch('?nxe=off', broken, true)).toBe(true)
		expect(emergencySwitch('', broken, true)).toBe(false)
	})
})
