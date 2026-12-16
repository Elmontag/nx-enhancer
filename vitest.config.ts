/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'node:path'

export default defineConfig({
	plugins: [vue()],
	resolve: { alias: { '@': resolve(__dirname, 'src') } },
	test: {
		environment: 'happy-dom',
		environmentOptions: { happyDOM: { url: 'https://cloud.example/index.php/apps/files/' } },
		include: ['tests/js/**/*.test.ts'],
		restoreMocks: true,
	},
})
