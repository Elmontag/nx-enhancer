/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { createApp, h } from 'vue'
import Palette from './features/palette/Palette.vue'
import Rail from './features/rail/Rail.vue'
import { createAppsStore } from './apps'
import { mountAnnouncements } from './features/announcements'
import { mountAppTitle } from './features/appTitle'
import { trackRecent } from './features/continuity/recent'
import { mountDashboard } from './features/dashboard'
import { emergencySwitch, localStore } from './features/emergency'
import { mountFrameFit } from './features/frameFit'
import { mountGlide } from './features/glide'
import { patchHeaderHeight } from './features/headerCompat'
import { applyMonoLogo } from './features/logo'
import { watchLogout } from './features/logout'
import { useOwnManifest, useOwnManifestEarly } from './features/manifest'
import { enableContinuity, isPage } from './features/media/navigate'
import { isStaged, listenToStage, resumeStage, stageOwner } from './features/media/stage'
import { initMedia, stopAllMedia } from './features/media/store'
import { watchInstall } from './features/rail/install'
import { createShortcutStore } from './features/shortcuts/store'
import { mountToasts } from './features/toasts'
import { readShellState } from './state'
import { NC } from '@/shared/compat'
import { isEditable, pageReady, waitFor } from '@/shared/dom'
import { syncMarks } from '@/shared/marks'

import './styles/index.scss'

const root = document.documentElement

/**
 * Restores Nextcloud's own interface: the layout CSS depends on this element.
 *
 * @param reason
 */
function off(reason?: unknown) {
	document.querySelector('meta[name="nxenhancer-shell"]')?.remove()
	syncMarks()
	root.classList.remove('nxe-shell')
	if (reason) {
		// eslint-disable-next-line no-console -- tells administrators why the interface stepped back
		console.warn('[NX Enhancer] switched off:', reason)
	}
}

/**
 * Runs before the scripts of the app (see PageListener::addShell), some of which take seconds:
 * the app bar stands in the first picture. Everything that
 * needs the page of the app or Nextcloud's globals comes after `pageReady`.
 */
async function boot() {
	syncMarks()
	const state = readShellState()
	if (!state || emergencySwitch(window.location.search, localStore(), state.canOptOut || state.user.isAdmin) || !/^body-(user|settings)$/.test(document.body?.id ?? '')) {
		off()
		return
	}
	if (!isStaged()) {
		useOwnManifestEarly()
	}
	const f = state.features
	if (f.rail) {
		applyMonoLogo(false)
	}
	const start = f.rail ? await waitFor<HTMLElement>(NC.headerStart, 8000) : null
	if (f.rail && !start) {
		off('header not found')
		return
	}
	root.classList.add('nxe-shell')
	const staged = isStaged()
	root.classList.toggle('nxe-in-stage', staged)
	const store = createAppsStore(state)
	const active = store.state.active
	if (f.media) {
		if (resumeStage(isPage)) {
			return
		}
		initMedia(active, stageOwner())
	}
	const shortcuts = f.shortcuts ? createShortcutStore(state.shortcuts?.own ?? [], state.shortcuts?.shared ?? []) : null

	let openPalette: (() => void) | null = null
	if (f.rail && start) {
		watchInstall()
		const host = document.createElement('div')
		host.className = 'nxe-rail-host'
		start.appendChild(host)
		const name = state.user.displayName || state.user.uid
		const user = { name, initials: name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') }
		createApp({ render: () => h(Rail, { store, lineIcons: state.lineIcons, names: f.names ? state.display.names : f.labels ? 'always' : 'never', mediaEnabled: f.media, shortcuts: state.shortcuts?.inRail ? shortcuts : null, user, onPalette: () => pageReady.then(() => openPalette?.()) }) }).mount(host)
	}

	await pageReady
	if (!staged) {
		useOwnManifest()
	}
	mountGlide()
	watchLogout(() => {
		if (f.media) {
			stopAllMedia()
		}
	})
	if (f.media) {
		enableContinuity(active)
		if (!staged) {
			listenToStage()
		}
	}

	// The stage (a page opened over the playing one) shows no banners and records no history
	if (f.announcements && !staged && state.announcements?.length) {
		mountAnnouncements(state.announcements, state.dismissedAnnouncements ?? [])
	}
	if (f.continuity && !staged) {
		trackRecent()
	}

	if (f.palette) {
		const host = document.createElement('div')
		document.body.appendChild(host)
		const vm = createApp({ render: () => h(Palette, {
			ref: 'p',
			store,
			lineIcons: state.lineIcons,
			providers: state.paletteProviders,
			isAdmin: state.user.isAdmin,
			shortcuts,
			actions: f.actions,
			enabledApps: state.enabledApps ?? {},
			recent: f.continuity ? [] : null,
		}) })
			.mount(host) as unknown as { $refs: { p: { open: () => void } } }
		openPalette = () => vm.$refs.p.open()
		document.addEventListener('keydown', (e) => {
			if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
				const inPalette = (e.target as Element | null)?.closest?.('#nxe-palette')
				if (isEditable(e.target) && !inPalette) {
					return
				}
				e.preventDefault()
				openPalette?.()
			}
		})
	}

	if (f.rail) {
		mountFrameFit()
		patchHeaderHeight()
		applyMonoLogo()
	}

	if (f.app_title) {
		mountAppTitle(store.state.apps.find((a) => a.id === active)?.name ?? null)
	}
	if (f.toasts) {
		mountToasts()
	}
	if (f.dashboard && active === 'dashboard') {
		const dash = await waitFor(NC.dashboard, 10000)
		if (dash) {
			mountDashboard(state, openPalette)
		}
	}
}

boot().catch(off)
