/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { recommended } from '@nextcloud/eslint-config'

export default [
	...recommended,
	{ ignores: ['js/**', 'css/**', 'node_modules/**', 'build/**', 'tests/e2e/results/**'] },
	{
		rules: {
			// Vite resolves TypeScript and Vue imports without extensions; the build is the check
			'import-extensions/extensions': 'off',
			// Short components (Rail, Palette, Banner) live in feature folders that name them
			'vue/multi-word-component-names': 'off',
			// One-line guards (`if (x) return`) read better than three lines
			'@stylistic/max-statements-per-line': 'off',
		},
	},
]
