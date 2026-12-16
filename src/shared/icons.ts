/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * Line icons (Lucide, ISC license, see LICENSES/ISC-lucide.txt).
 */

import type { Component } from 'vue'

import {
	Activity,
	Bookmark,
	Calendar,
	Camera,
	ClipboardList,
	Cloud,
	Contact,
	FileText,
	Folder,
	House,
	Image,
	Mail,
	Map,
	MessageCircle,
	Music,
	NotebookPen,
	Rss,
	Settings,
	SquareCheckBig,
	SquareKanban,
	Terminal,
	Users,
	Video,
} from 'lucide-vue-next'

/**
 * Uniform line icons for well-known apps. Every other app – including ones we
 * have never heard of – keeps its own icon, tinted like the rest of the rail.
 */
const KNOWN: Record<string, Component> = {
	dashboard: House,
	files: Folder,
	photos: Image,
	memories: Image,
	music: Music,
	audioplayer: Music,
	calendar: Calendar,
	mail: Mail,
	notes: NotebookPen,
	richdocuments: FileText,
	onlyoffice: FileText,
	eurooffice: FileText,
	text: FileText,
	activity: Activity,
	contacts: Contact,
	spreed: MessageCircle,
	deck: SquareKanban,
	tasks: SquareCheckBig,
	news: Rss,
	bookmarks: Bookmark,
	forms: ClipboardList,
	occweb: Terminal,
	maps: Map,
	camera: Camera,
	cospend: Users,
	files_external: Cloud,
	settings: Settings,
	video: Video,
}

/**
 *
 * @param appId
 */
export function lineIconFor(appId: string): Component | null {
	return KNOWN[appId] ?? null
}
