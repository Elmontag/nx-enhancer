/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { Instance, Role } from './env'

import { chromium } from '@playwright/test'
import { INSTANCES, occ, password, setLayout, statePath, USERS } from './env'
import { LAUNCH } from './launch'

/** Creates the test accounts (a person's own admin account stays untouched), resets personal settings and logs both roles in. */
export default async function globalSetup() {
	const browser = await chromium.launch(LAUNCH)
	for (const instance of Object.keys(INSTANCES) as Instance[]) {
		for (const role of Object.keys(USERS) as Role[]) {
			try {
				occ(instance, ['user:info', USERS[role]])
			} catch {
				occ(instance, ['user:add', '--password-from-env', '--display-name=' + (role === 'admin' ? 'Test Admin' : 'Erika Test'), USERS[role]], { OC_PASS: password(role) })
			}
			occ(instance, ['user:resetpassword', '--password-from-env', USERS[role]], { OC_PASS: password(role) })
			if (role === 'admin') {
				occ(instance, ['group:adduser', 'admin', USERS.admin])
			}
			setLayout(instance, USERS[role])
			for (const key of ['rail_pinned', 'rail_customized', 'dashboard_sizes', 'optout', 'shortcuts', 'capture_kind', 'capture_board']) {
				occ(instance, ['user:setting', '--delete', USERS[role], 'nxenhancer', key])
			}
			const ctx = await browser.newContext({ ignoreHTTPSErrors: false })
			const page = await ctx.newPage()
			await page.goto(INSTANCES[instance].base + '/login')
			await page.fill('#user', USERS[role])
			await page.fill('#password', password(role))
			await page.press('#password', 'Enter')
			await page.waitForURL(/\/apps\//, { timeout: 60_000 })
			await ctx.storageState({ path: statePath(instance, role) })
			await ctx.close()
		}
	}
	await browser.close()
}
