/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * Test instances from dev/docker-compose.yml. Passwords come from dev/secrets
 * (created locally, never committed).
 */

import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))

export const ROOT = resolve(HERE, '../..')
export const SECRETS = resolve(ROOT, 'dev/secrets')
export const STATE = resolve(HERE, '.auth')

// name of the reverse proxy before Nextcloud 34, if there is one (see dev/docker-compose.yml)
if (existsSync(resolve(ROOT, 'dev/.env'))) {
	process.loadEnvFile(resolve(ROOT, 'dev/.env'))
}
export const DEV_HOST = process.env.NXE_DEV_HOST ?? ''

const ALL = {
	nc34: { base: process.env.NXE_NC34 ?? (DEV_HOST ? `${process.env.NXE_DEV_PROTO ?? 'http'}://${DEV_HOST}` : 'http://127.0.0.1:8840'), service: 'nc34' },
	nc35: { base: process.env.NXE_NC35 ?? 'http://127.0.0.1:8841', service: 'nc35' },
	// the coming major (daily build of master): only with NXE_NEXT=1, see make test-next
	nc36: { base: process.env.NXE_NC36 ?? 'http://127.0.0.1:8842', service: 'nc36' },
} as const
export type Instance = keyof typeof ALL
const NEXT: Instance[] = ['nc36']
export const INSTANCES = Object.fromEntries(Object.entries(ALL)
	.filter(([id]) => process.env.NXE_NEXT === '1' || !NEXT.includes(id as Instance))) as Record<Instance, (typeof ALL)[Instance]>

export const USERS = { admin: 'nxe-e2e-admin', user: 'nxe-e2e-user' } as const
export type Role = keyof typeof USERS

export function password(role: Role): string {
	const file = resolve(SECRETS, role === 'admin' ? 'admin' : 'e2e-user')
	mkdirSync(SECRETS, { recursive: true })
	try {
		// written only if there is none yet
		writeFileSync(file, randomBytes(18).toString('base64url') + 'Aa1!', { mode: 0o600, flag: 'wx' })
	} catch (e) {
		if ((e as NodeJS.ErrnoException).code !== 'EEXIST') {
			throw e
		}
	}
	return readFileSync(file, 'utf8').trim()
}

export function occ(instance: Instance, args: string[], env: Record<string, string> = {}): string {
	const envArgs = Object.keys(env).flatMap((k) => ['-e', k])
	return execFileSync('docker', ['compose', '-f', resolve(ROOT, 'dev/docker-compose.yml'), 'exec', '-T', '-u', 'www-data', ...envArgs, INSTANCES[instance].service, 'php', 'occ', ...args], { encoding: 'utf8', env: { ...process.env, ...env } })
}

/** Everyday widgets, a Nextcloud one and the admin ones (the server leaves those out for normal accounts). */
export const LAYOUT = ['today', 'capture', 'upcoming', 'tasks', 'inbox', 'continue', 'notes'].map((id) => 'nxenhancer-' + id)
	.concat('calendar', ['favorites', 'storage', 'actions', 'health', 'security', 'log', 'design', 'accounts', 'cloudstorage', 'broadcast'].map((id) => 'nxenhancer-' + id))

/** The widgets on someone's dashboard. Specs share the accounts and run side by side: keep to LAYOUT except in the stateful ones. */
export function setLayout(instance: Instance, uid: string, ids: string[] = LAYOUT): void {
	// deleted first: occ cannot overwrite a value the dashboard itself saved (other value type)
	occ(instance, ['user:setting', '--delete', uid, 'dashboard', 'layout'])
	occ(instance, ['user:setting', uid, 'dashboard', 'layout', ids.join(',')])
}

export const statePath = (instance: Instance, role: Role) => resolve(STATE, `${instance}-${role}.json`)
