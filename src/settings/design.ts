/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { createApp } from 'vue'
import DesignSettings from './DesignSettings.vue'
import { followBackground } from './liveBackground'

import './settings.scss'

const el = document.getElementById('nxenhancer-design')
if (el) {
	followBackground()
	createApp(DesignSettings).mount(el)
}
