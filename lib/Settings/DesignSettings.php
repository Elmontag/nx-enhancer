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
use OCP\Settings\IDelegatedSettings;
use OCP\Util;

/**
 * Administration → Theming: theme templates and custom CSS.
 */
class DesignSettings implements IDelegatedSettings {
	public function __construct(
		private IL10N $l,
	) {
	}

	public function getForm(): TemplateResponse {
		Util::addTranslations(Application::APP_ID);
		Util::addStyle(Application::APP_ID, 'nxenhancer-design');
		Util::addScript(Application::APP_ID, 'nxenhancer-design');
		return new TemplateResponse(Application::APP_ID, 'settings', ['id' => 'nxenhancer-design']);
	}

	public function getSection(): string {
		return 'theming';
	}

	public function getPriority(): int {
		return 90;
	}

	public function getName(): ?string {
		return $this->l->t('Theme templates and custom CSS');
	}

	/**
	 * Empty on purpose: delegated administrators write through this app's own controllers, which
	 * validate every value. Keys listed here could be written unchecked via the provisioning API.
	 */
	public function getAuthorizedAppConfig(): array {
		return [];
	}
}
