/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it } from 'vitest'
import { takeOverLocal } from '@/widgets/common/sources'

describe('values of older versions move from the browser to the server once', () => {
	beforeEach(() => localStorage.clear())

	it('reads the old value once and removes it', () => {
		localStorage.setItem('nxenhancer.inbox.hidden', JSON.stringify({ 'form:a': 5 }))
		expect(takeOverLocal('inbox.hidden')).toEqual({ 'form:a': 5 })
		expect(localStorage.getItem('nxenhancer.inbox.hidden')).toBeNull()
		expect(takeOverLocal('inbox.hidden')).toBeNull()
	})

	it('drops what cannot be read', () => {
		localStorage.setItem('nxenhancer.capture.kind', '{broken')
		expect(takeOverLocal('capture.kind')).toBeNull()
		expect(localStorage.getItem('nxenhancer.capture.kind')).toBeNull()
	})
})
