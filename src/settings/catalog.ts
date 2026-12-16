/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * Texts for the settings pages. Keys match lib/Config/Schema.php; adding a module
 * means one schema entry there and one entry here.
 */

import { t } from '@/shared/l10n'

export interface Entry { label: string, description: string }

export const FEATURES: Record<string, () => Entry> = {
	feature_rail: () => ({ label: t('App rail'), description: t('A slim bar on the left with the apps each person pins, badges for news and a marker for new apps. On phones it becomes a bottom bar.') }),
	feature_palette: () => ({ label: t('Command palette'), description: t('Ctrl+K (⌘K) opens one place to switch apps, open settings and search across all apps.') }),
	feature_media: () => ({ label: t('Continuous playback'), description: t('Music and videos keep playing while people switch apps in the same tab. A mini player controls playback from anywhere.') }),
	feature_dashboard: () => ({ label: t('Dashboard layout'), description: t('Widgets in a responsive grid with three sizes, and a separate tab for administration widgets.') }),
	feature_widgets: () => ({ label: t('Additional widgets'), description: t('Today, Upcoming events, Tasks, Waiting for you, Continue, Quick capture, Your storage and – for administrators – system health, accounts, messages and the log.') }),
	feature_app_title: () => ({ label: t('App titles'), description: t('Shows the name of the current app above its navigation.') }),
	feature_toasts: () => ({ label: t('Calm notifications'), description: t('Short messages (toasts) appear in one place next to the rail instead of covering content.') }),
	feature_announcements: () => ({ label: t('Announcements'), description: t('Messages from the administration at the top of every app, for everyone or for groups, with a start and an end.') }),
	feature_shortcuts: () => ({ label: t('Shortcuts'), description: t('People pin any page (a board, a folder, a chat) to the rail; the administration can share shortcuts with groups.') }),
	feature_actions: () => ({ label: t('Quick actions'), description: t('Type in the palette to create an event, a task or a note, set your status or switch between light and dark.') }),
	feature_continuity: () => ({ label: t('Continue on other devices'), description: t('The palette shows the pages someone opened last – also those from their phone or another computer.') }),
}

export const PRESETS: Record<string, () => Entry> = {
	line_icons: () => ({ label: t('Uniform line icons'), description: t('Well-known apps get matching line icons in the rail and the palette.') }),
	media_continue: () => ({ label: t('Keep playing while switching apps'), description: t('Opens other apps over the playing page instead of stopping the music.') }),
	dashboard_hero: () => ({ label: t('Dashboard header'), description: t('Greeting, date and quick actions at the top of the dashboard.') }),
	toasts_bottom: () => ({ label: t('Notifications next to the rail'), description: t('Collects short messages at the bottom left.') }),
	rail_shortcuts: () => ({ label: t('Shortcuts in the rail'), description: t('Shows pinned pages below the apps.') }),
	recent_sync: () => ({ label: t('Remember recently opened pages'), description: t('Only for the person themselves, to continue on another device. Can be cleared at any time.') }),
}

/** Presets with more than on and off: one row with a list, the same for administration and people. */
export const CHOICES: Record<string, () => Entry & { options: Record<string, string> }> = {
	rail_names: () => ({
		label: t('App names in the rail'),
		description: t('On hover, the icon unfolds to show the name. Always is easier for people who do not know the icons yet; the rail becomes a little wider.'),
		options: { never: t('Never'), hover: t('On hover'), always: t('Always') },
	}),
	hero_edge: () => ({
		label: t('Edge below the header'),
		description: t('Soft: the picture runs out below the header of the start page. Hard: the header is a band of its own.'),
		options: { theme: t('As the template says'), soft: t('Soft'), hard: t('Hard') },
	}),
	ui_density: () => ({
		label: t('Size of the interface'),
		description: t('Large makes text and buttons bigger everywhere – helpful on touch screens and for people who see less well.'),
		options: { comfortable: t('Standard'), large: t('Large – bigger text and buttons') },
	}),
}
