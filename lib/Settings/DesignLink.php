<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Settings;

use OCA\NxEnhancer\AppInfo\Application;
use OCP\AppFramework\Http\TemplateResponse;
use OCP\IL10N;
use OCP\IURLGenerator;
use OCP\Settings\ISettings;
use OCP\Util;

/**
 * Administration → Theming: where to find the theme templates and the custom CSS now.
 * Not delegable on purpose: it is a link, the page behind it checks the rights.
 */
class DesignLink implements ISettings {
	public function __construct(
		private IL10N $l,
		private IURLGenerator $urls,
	) {
	}

	public function getForm(): TemplateResponse {
		Util::addScript(Application::APP_ID, 'nxenhancer-design');
		return new TemplateResponse(Application::APP_ID, 'design-link', [
			'href' => $this->urls->linkToRoute('settings.AdminSettings.index', ['section' => Application::APP_ID]) . '#design',
			'label' => $this->l->t('Theme templates and own designs'),
		], TemplateResponse::RENDER_AS_BLANK);
	}

	public function getSection(): string {
		return 'theming';
	}

	public function getPriority(): int {
		return 90;
	}
}
