<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Settings;

use OCA\NxEnhancer\AppInfo\Application;
use OCA\NxEnhancer\Config\SettingsService;
use OCA\NxEnhancer\Controller\AdminConfigController;
use OCA\NxEnhancer\Service\AboutService;
use OCA\NxEnhancer\Service\NavigationService;
use OCA\NxEnhancer\Service\ThemeService;
use OCP\AppFramework\Http\TemplateResponse;
use OCP\AppFramework\Services\IInitialState;
use OCP\IGroup;
use OCP\IGroupManager;
use OCP\IL10N;
use OCP\Settings\IDelegatedSettings;
use OCP\Util;

/**
 * Administration → Interface: features, access, rail, palette, presets.
 */
class AdminSettings implements IDelegatedSettings {
	public function __construct(
		private SettingsService $settings,
		private NavigationService $navigation,
		private IGroupManager $groups,
		private IInitialState $initialState,
		private IL10N $l,
		private FormAccess $access,
		private ThemeService $themes,
		private AboutService $about,
	) {
	}

	public function getForm(): TemplateResponse {
		$keys = AdminConfigController::keys();
		$can = $this->access->forms();
		// name of the chosen design for its tile; the design itself loads with the design form's rights
		$this->initialState->provideInitialState('admin', [
			'can' => $can,
			'about' => $this->about->info(true),
			'template' => $can['design'] ? ($this->themes->activeName() ?? $this->l->t('None')) : '',
			'values' => array_intersect_key($this->settings->adminValues(), array_flip($keys)),
			'groups' => array_map(static fn (IGroup $g): array => ['id' => $g->getGID(), 'name' => $g->getDisplayName()], $this->groups->search('', 500)),
			'apps' => array_map(static fn (array $a): array => ['id' => $a['id'], 'name' => $a['name'], 'icon' => $a['icon']], $this->navigation->apps()),
		]);
		Util::addTranslations(Application::APP_ID);
		Util::addStyle(Application::APP_ID, 'nxenhancer-admin');
		Util::addScript(Application::APP_ID, 'nxenhancer-admin');
		return new TemplateResponse(Application::APP_ID, 'settings', ['id' => 'nxenhancer-admin']);
	}

	public function getSection(): string {
		return Application::APP_ID;
	}

	public function getPriority(): int {
		return 10;
	}

	public function getName(): ?string {
		return $this->l->t('Interface enhancements');
	}

	/**
	 * Empty on purpose: delegated administrators write through this app's own controllers, which
	 * validate every value. Keys listed here could be written unchecked via the provisioning API.
	 */
	public function getAuthorizedAppConfig(): array {
		return [];
	}
}
