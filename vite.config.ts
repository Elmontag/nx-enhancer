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
	login: entry('login.ts'),
	widgets: entry('widgets/main.ts'),
	admin: entry('settings/admin.ts'),
	design: entry('settings/design.ts'),
	personal: entry('settings/personal.ts'),
}, {
	appName: 'nxenhancer',
	createEmptyCSSEntryPoints: true,
	extractLicenseInformation: { includeSourceMaps: true },
	config: {
		build: {
			sourcemap: true,
			rollupOptions: {
				output: {
					// Left alone, every icon and helper used twice becomes a file of its own: the app bar
					// had to wait for 28 of them. Everything the shell shares goes into one.
					manualChunks: (id: string) => /node_modules\/(@?vue\/|@vue\/|lucide-vue-next\/)|\/src\/shared\/(dom|l10n|url|icons|types|prefs|api|remember)\.ts|node_modules\/@nextcloud\/(l10n|router|auth|initial-state|axios|event-bus|browser-storage)\//.test(id) ? 'base' : undefined,
				},
			},
		},
		resolve: { alias: { '@': resolve('src') } },
	},
})
