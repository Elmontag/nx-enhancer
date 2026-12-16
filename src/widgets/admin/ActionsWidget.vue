<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import { generateUrl } from '@nextcloud/router'
import { Activity, LayoutGrid, List, LockKeyhole, Palette, Share2, Users, UserX } from 'lucide-vue-next'
import { hasApp } from '../common/context'
import { t } from '@/shared/l10n'

/** One click to the administration pages used most; pages of apps that are not enabled are left out. */
const links = [
	{ icon: Users, label: () => t('Accounts'), href: '/settings/users' },
	{ icon: UserX, label: () => t('Disabled accounts'), href: '/settings/users/disabled' },
	{ icon: LayoutGrid, label: () => t('Apps'), href: '/settings/apps' },
	{ icon: Share2, label: () => t('Sharing'), href: '/settings/admin/sharing' },
	{ icon: LockKeyhole, label: () => t('Security'), href: '/settings/admin/security' },
	{ icon: List, label: () => t('Logging'), href: '/settings/admin/logging', app: 'logreader' },
	{ icon: Palette, label: () => t('Design'), href: '/settings/admin/theming' },
	{ icon: Activity, label: () => t('System'), href: '/settings/admin/serverinfo', app: 'serverinfo' },
].filter((l) => !l.app || hasApp(l.app))
</script>

<template>
	<nav class="nxe-quick" :aria-label="t('Quick actions')">
		<a
			v-for="l in links"
			:key="l.href"
			class="nxe-quick__a"
			:href="generateUrl(l.href)">
			<component :is="l.icon" :size="16" aria-hidden="true" />
			<span>{{ l.label() }}</span>
		</a>
	</nav>
</template>
