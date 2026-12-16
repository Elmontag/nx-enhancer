/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { createAppConfig } from '@nextcloud/vite-config'
import { join, resolve } from 'node:path'

const entry = (p: string) => resolve(join('src', p))

export default createAppConfig({
	early: entry('shell/early.ts'),
	shell: entry('shell/main.ts'),
	widgets: entry('widgets/main.ts'),
	admin: entry('settings/admin.ts'),
	design: entry('settings/design.ts'),
	personal: entry('settings/personal.ts'),
}, {
	appName: 'nxenhancer',
	createEmptyCSSEntryPoints: true,
	extractLicenseInformation: { includeSourceMaps: true },
	config: {
		build: { sourcemap: true },
		resolve: { alias: { '@': resolve('src') } },
	},
})
