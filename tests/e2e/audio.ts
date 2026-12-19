/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { Page } from '@playwright/test'

import { expect } from './fixtures'

/**
 * Plays a generated tone from the user's own files: any app that plays an <audio> counts.
 *
 * @param page page of the signed-in user
 */
export async function startAudio(page: Page) {
	await page.evaluate(async () => {
		const w = window as unknown as { OC: { requestToken: string, getCurrentUser: () => { uid: string } } }
		// two minutes of a quiet 440 Hz tone, 8 kHz mono 8 bit
		const rate = 8000
		const n = rate * 120
		const buf = new Uint8Array(44 + n)
		const dv = new DataView(buf.buffer)
		const s = (o: number, t: string) => [...t].forEach((c, i) => dv.setUint8(o + i, c.charCodeAt(0)))
		s(0, 'RIFF'); dv.setUint32(4, 36 + n, true); s(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true)
		dv.setUint32(24, rate, true); dv.setUint32(28, rate, true); dv.setUint16(32, 1, true); dv.setUint16(34, 8, true); s(36, 'data'); dv.setUint32(40, n, true)
		for (let i = 0; i < n; i++) {
			buf[44 + i] = 128 + Math.round(8 * Math.sin((2 * Math.PI * 440 * i) / rate))
		}
		const url = `/remote.php/dav/files/${encodeURIComponent(w.OC.getCurrentUser().uid)}/nxe-e2e-tone.wav`
		await fetch(url, { method: 'PUT', body: buf, headers: { requesttoken: w.OC.requestToken } })
		const a = document.createElement('audio')
		a.id = 'nxe-test-audio'
		a.src = url
		document.body.append(a)
		await a.play()
	})
	await expect.poll(() => page.evaluate(() => !(document.getElementById('nxe-test-audio') as HTMLAudioElement).paused)).toBe(true)
}
