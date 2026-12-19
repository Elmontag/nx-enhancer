<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Settings;

use OCA\NxEnhancer\AppInfo\Application;
use OCA\NxEnhancer\Service\AboutService;
use OCP\AppFramework\Http\TemplateResponse;
use OCP\AppFramework\Services\IInitialState;
use OCP\IL10N;
use OCP\Settings\IDelegatedSettings;
use OCP\Util;

/**
 * Theme templates and custom CSS. Its own form, so that the design can be delegated without the
 * rest of the administration. Administrators (and those who may use the other form as well) get
 * the design on the page of AdminSettings; this form then stays empty instead of showing it twice.
 */
class DesignSettings implements IDelegatedSettings {
	public function __construct(
		private IL10N $l,
		private FormAccess $access,
		private IInitialState $initialState,
		private AboutService $about,
	) {
	}

	public function getForm(): TemplateResponse {
		$can = $this->access->forms();
		if ($can['interface']) {
			return new TemplateResponse(Application::APP_ID, 'empty', [], TemplateResponse::RENDER_AS_BLANK);
		}
		$this->initialState->provideInitialState('admin', ['can' => $can, 'about' => $this->about->info(true)]);
		Util::addTranslations(Application::APP_ID);
		Util::addStyle(Application::APP_ID, 'nxenhancer-admin');
		Util::addScript(Application::APP_ID, 'nxenhancer-admin');
		return new TemplateResponse(Application::APP_ID, 'settings', ['id' => 'nxenhancer-admin']);
	}

	public function getSection(): string {
		return Application::APP_ID;
	}

	public function getPriority(): int {
		return 90;
	}

	public function getName(): ?string {
		return $this->l->t('Theme templates and own designs');
	}

	/**
	 * Empty on purpose: delegated administrators write through this app's own controllers, which
	 * validate every value. Keys listed here could be written unchecked via the provisioning API.
	 */
	public function getAuthorizedAppConfig(): array {
		return [];
	}
}
