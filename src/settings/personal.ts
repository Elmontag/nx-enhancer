/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { loadState } from '@nextcloud/initial-state'
import { createApp } from 'vue'
import PersonalSettings from './PersonalSettings.vue'
import { followBackground } from './liveBackground'

import './settings.scss'

const el = document.getElementById('nxenhancer-personal')
if (el) {
	followBackground()
	createApp(PersonalSettings, { initial: loadState('nxenhancer', 'personal') }).mount(el)
}
