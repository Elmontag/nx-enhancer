/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

export interface NavApp {
	id: string
	app: string
	name: string
	href: string
	icon: string
	order: number
	unread: number
	active: boolean
}

/** h = flat, then a third, two thirds, a whole row; t = in the header, never stored as a size (Place) */
export type Size = 't' | 'h' | 's' | 'm' | 'l'

/** A widget as a card of its own or in the header of the start page */
export type Place = 'card' | 'header'

export interface ShellState {
	/** running focus hour, from the person's settings */
	focus?: { until: number, prev: string, msg?: string } | null
	user: { uid: string, displayName: string, isAdmin: boolean }
	instanceName: string
	features: {
		rail: boolean
		palette: boolean
		media: boolean
		dashboard: boolean
		widgets: boolean
		app_title: boolean
		toasts: boolean
		hero: boolean
		announcements: boolean
		shortcuts: boolean
		actions: boolean
		continuity: boolean
		/** display flags */
		large: boolean
		labels: boolean
		/** app names show up on hover: display.names says how */
		names: boolean
		/** no theme template and no custom CSS: Nextcloud's own background stays */
		bare: boolean
	}
	lineIcons: boolean
	rail: { pinned: string[], customized: boolean, max: number }
	seenApps: string[]
	firstRun: boolean
	paletteProviders: string[]
	dashboardSizes: Record<string, Size>
	/** Widgets that can stand in the header, and where they do */
	dashboardPlaces?: Record<string, Place>
	/** Settings of those places the administration has locked */
	dashboardFixed?: string[]
	apps: NavApp[]
	canOptOut: boolean
	/** The person may choose a background of their own in Nextcloud */
	canBackground: boolean
	/** Only those meant for this person right now, filtered on the server */
	announcements: Announcement[]
	/** Ids this person dismissed that still exist */
	dismissedAnnouncements: string[]
	shortcuts: { own: Shortcut[], shared: Shortcut[], inRail: boolean }
	display: { density: 'comfortable' | 'large', names: 'never' | 'hover' | 'tag' | 'always' }
	/** Which apps are enabled for this person (for actions that depend on them) */
	enabledApps: Record<string, boolean>
}

export type Level = 'info' | 'warning' | 'critical'

export interface Announcement {
	id: string
	title: string
	body: string
	level: Level
	link: string
	dismissible: boolean
}

export const SHORTCUT_ICONS = ['link', 'folder', 'calendar', 'book', 'users', 'home', 'cart', 'heart', 'star', 'briefcase', 'school', 'chat', 'file', 'image', 'music', 'list'] as const
export type ShortcutIcon = typeof SHORTCUT_ICONS[number]

export interface Shortcut {
	id: string
	title: string
	url: string
	icon: ShortcutIcon
	/** shared shortcuts only: id of an uploaded picture, shown instead of the icon */
	image?: string
	/** show the picture in the colour of the rail */
	tint?: boolean
	shared?: boolean
}

export type Device = 'phone' | 'tablet' | 'desktop'

export interface RecentPage {
	path: string
	title: string
	app: string
	t: number
	device: Device
}

/** Personal values the shell writes back (subset of the user config). */
export interface UserPatch {
	rail_pinned?: string[]
	rail_customized?: boolean
	seen_apps?: string[]
	dashboard_sizes?: Record<string, Size>
	today_hidden_calendars?: string[]
	optout?: boolean
	dismissed_announcements?: string[]
	shortcuts?: Array<Pick<Shortcut, 'id' | 'title' | 'url' | 'icon'>>
	recent_pages?: RecentPage[]
	capture_kind?: string
	capture_board?: number
	inbox_hidden?: Array<{ k: string, at: number }>
	inbox_seen?: number
	focus?: Array<{ until: number, prev: string, msg?: string }>
	line_icons?: boolean | null
	media_continue?: boolean | null
	dashboard_hero?: boolean | null
	today_place?: Place | null
	capture_place?: Place | null
	toasts_bottom?: boolean | null
}
