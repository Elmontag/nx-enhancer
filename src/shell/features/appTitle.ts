/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { NC } from '@/shared/compat'
import { onDomChange } from '@/shared/dom'
import { t } from '@/shared/l10n'

/**
 * Shows the app's name above its navigation. Only an attribute is set on the
 * navigation element; the text is drawn by CSS (attr()), so the app's own DOM
 * stays untouched and the name can never be interpreted as markup.
 *
 * @param name
 */
export function mountAppTitle(name: string | null): void {
	const title = document.body.id === 'body-settings' ? t('Settings') : name
	if (!title) {
		return
	}
	const apply = () => {
		document.querySelectorAll<HTMLElement>(NC.appNavigationContent).forEach((nav) => {
			if (nav.dataset.nxeTitle !== title && !nav.closest('.modal-container')) {
				nav.dataset.nxeTitle = title
			}
		})
	}
	apply()
	onDomChange(apply)
}
