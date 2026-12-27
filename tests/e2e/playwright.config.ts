/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { Instance } from './env'

import { defineConfig } from '@playwright/test'
import { INSTANCES } from './env'
import { LAUNCH } from './launch'

export interface Options { instance: Instance }

const STATEFUL = [/settings\.spec\.ts/, /modules\.spec\.ts/, /capture\.spec\.ts/, /designs\.spec\.ts/]

export default defineConfig<Options>({
	testDir: '.',
	testMatch: /.*\.spec\.ts/,
	globalSetup: './global-setup.ts',
	outputDir: './results',
	timeout: 60_000,
	expect: { timeout: 10_000 },
	fullyParallel: false,
	workers: 2,
	retries: 0,
	reporter: [['list'], ['html', { outputFolder: './report', open: 'never' }]],
	use: { launchOptions: LAUNCH, trace: 'retain-on-failure', screenshot: 'only-on-failure', locale: 'en-US', timezoneId: 'Europe/Berlin' },
	// Specs that change global settings or the shared test account (opt-out, shortcuts,
	// display size) run after the others and one after another, never next to them.
	projects: (Object.keys(INSTANCES) as Instance[]).flatMap((instance) => {
		const use = { instance, baseURL: INSTANCES[instance].base, viewport: { width: 1440, height: 900 } }
		return [
			{ name: instance, use, testIgnore: STATEFUL },
			{ name: `${instance}-settings`, use, testMatch: /settings\.spec\.ts/, dependencies: [instance] },
			{ name: `${instance}-modules`, use, testMatch: /modules\.spec\.ts/, dependencies: [`${instance}-settings`] },
			{ name: `${instance}-late`, use, testMatch: /(capture|designs)\.spec\.ts/, dependencies: [`${instance}-modules`] },
		]
	}),
})
