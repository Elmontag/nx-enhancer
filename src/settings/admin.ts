/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { loadState } from '@nextcloud/initial-state'
import { createApp } from 'vue'
import AdminSettings from './AdminSettings.vue'

import './settings.scss'
import './admin/admin.scss'

const el = document.getElementById('nxenhancer-admin')
if (el) {
	createApp(AdminSettings, { initial: loadState('nxenhancer', 'admin') }).mount(el)
}
