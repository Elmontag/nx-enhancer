/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { reactive } from 'vue'

/** Set once the hint was closed: installing is a choice per device, so it is remembered there. */
export const INSTALL_KEY = 'nxenhancer.installHint'

/** How this browser installs the cloud as an app: its own dialog, the share menu (iOS), or not at all. */
export type InstallWay = 'prompt' | 'ios' | null

/**
 * Whether and how to offer installing.
 *
 * @param o what is known about this browser
 * @param o.standalone the page already runs as an installed app
 * @param o.dismissed the person closed the hint on this device
 * @param o.prompt the browser offered its install dialog (beforeinstallprompt)
 * @param o.ios iPhone or iPad: installed from the share menu
 */
export function installWay(o: { standalone: boolean, dismissed: boolean, prompt: boolean, ios: boolean }): InstallWay {
	if (o.standalone || o.dismissed) {
		return null
	}
	return o.prompt ? 'prompt' : o.ios ? 'ios' : null
}

/**
 * iPhone and iPad, also iPads that call themselves a Mac.
 *
 * @param ua the user agent
 * @param touchPoints navigator.maxTouchPoints
 */
export const isIos = (ua: string, touchPoints: number): boolean => /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)

interface PromptEvent extends Event {
	prompt: () => Promise<void>
	userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export const install = reactive<{ way: InstallWay }>({ way: null })
let offered: PromptEvent | null = null

/**
 * Reads the stored choice.
 */
function dismissed(): boolean {
	try {
		return localStorage.getItem(INSTALL_KEY) === 'off'
	} catch {
		return false
	}
}

/**
 * Works out the way again.
 */
function update() {
	const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
	install.way = installWay({ standalone, dismissed: dismissed(), prompt: offered !== null, ios: isIos(navigator.userAgent, navigator.maxTouchPoints ?? 0) })
}

/**
 * Listens for the browser's offer. Its own small banner stays away while the hint is there.
 */
export function watchInstall() {
	window.addEventListener('beforeinstallprompt', (e) => {
		if (dismissed()) {
			return
		}
		e.preventDefault()
		offered = e as PromptEvent
		update()
	})
	window.addEventListener('appinstalled', () => {
		offered = null
		install.way = null
	})
	update()
}

/**
 * Opens the browser's install dialog.
 */
export async function installNow(): Promise<void> {
	const e = offered
	if (!e) {
		return
	}
	await e.prompt()
	const { outcome } = await e.userChoice
	if (outcome === 'accepted') {
		offered = null
		install.way = null
	}
}

/**
 * Closes the hint for good on this device.
 */
export function dismissInstall() {
	try {
		localStorage.setItem(INSTALL_KEY, 'off')
	} catch {
		// without storage it comes back on the next page; nothing else to do
	}
	install.way = null
}
