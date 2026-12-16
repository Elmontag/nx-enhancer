/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * Every place where the code depends on a particular Nextcloud version or on
 * Nextcloud markup is marked with
 *
 *     @nc-compat <versions>: <reason>
 *
 * <versions> is a single major ("34"), a range ("34-35") or open-ended ("35+").
 * The same marker is used in line comments of TypeScript/Vue, in block comments
 * of CSS/SCSS and in PHP. `node tools/compat-report.mjs` lists all of them by
 * version, so legacy branches can be found and removed when support for
 * an old version is dropped. Version switches in code go through this module only.
 */

/** Major version of the running Nextcloud server, 0 if unknown. */
export function ncMajor(): number {
	const v = (window as unknown as { OC?: { config?: { version?: string } } }).OC?.config?.version ?? ''
	const major = Number.parseInt(v.split('.')[0] ?? '', 10)
	return Number.isFinite(major) ? major : 0
}

export const atLeast = (major: number): boolean => ncMajor() >= major

/**
 * Nextcloud markup the shell attaches to. Kept in one place so a markup change in a
 * future release is a one-line fix.
 */
export const NC = {
	header: '#header',
	headerStart: '#header .header-start',
	// @nc-compat 35+: unified search moved into its own .header-center
	headerCenter: '#header .header-center',
	logo: '#header #nextcloud .logo',
	// @nc-compat 34-35: NcAppNavigation renders its list in .app-navigation__content; legacy apps use #app-navigation
	appNavigationContent: '.app-navigation .app-navigation__content, #app-navigation:not(.app-navigation)',
	dashboard: '#app-dashboard',
	dashboardPanels: '#app-dashboard .panels',
	dashboardPanel: '#app-dashboard .panels > .panel',
	dashboardEditButton: '#app-dashboard > .footer button',
	// @nc-compat 34-35: own status on the dashboard (li#status-status) and in the account menu
	dashboardStatus: '#app-dashboard #status-status button',
	accountMenuButton: '#user-menu > button',
	accountMenuStatus: '[class*="_userStatusMenuItem_"] a',
	toast: 'body > .toastify',
} as const
