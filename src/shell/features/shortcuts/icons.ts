/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { ShortcutIcon } from '@/shared/types'

import { BookOpen, Briefcase, Calendar, FileText, Folder, GraduationCap, Heart, House, Image, Link, ListChecks, MessageCircle, Music, ShoppingCart, Star, Users } from 'lucide-vue-next'

export const SHORTCUT_ICON: Record<ShortcutIcon, typeof Link> = {
	link: Link,
	folder: Folder,
	calendar: Calendar,
	book: BookOpen,
	users: Users,
	home: House,
	cart: ShoppingCart,
	heart: Heart,
	star: Star,
	briefcase: Briefcase,
	school: GraduationCap,
	chat: MessageCircle,
	file: FileText,
	image: Image,
	music: Music,
	list: ListChecks,
}

/**
 * A good first icon for a page, guessed from its app.
 *
 * @param app
 */
export function guessIcon(app: string | null): ShortcutIcon {
	switch (app) {
		case 'files': return 'folder'
		case 'calendar': return 'calendar'
		case 'spreed': return 'chat'
		case 'deck': case 'tasks': return 'list'
		case 'photos': case 'memories': return 'image'
		case 'music': return 'music'
		case 'notes': case 'collectives': case 'wiki': return 'book'
		case 'contacts': return 'users'
		default: return 'link'
	}
}
