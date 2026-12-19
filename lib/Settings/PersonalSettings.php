<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Settings;

use OCA\NxEnhancer\AppInfo\Application;
use OCA\NxEnhancer\Config\SettingsService;
use OCA\NxEnhancer\Service\AboutService;
use OCA\NxEnhancer\Service\AccessService;
use OCA\NxEnhancer\Service\BackgroundChoice;
use OCA\NxEnhancer\Service\ThemeService;
use OCP\AppFramework\Http\TemplateResponse;
use OCP\AppFramework\Services\IInitialState;
use OCP\IUserSession;
use OCP\Settings\ISettings;
use OCP\Util;

/**
 * Personal settings → Appearance and accessibility: the user's own choices.
 */
class PersonalSettings implements ISettings {
	public function __construct(
		private SettingsService $settings,
		private AboutService $about,
		private AccessService $access,
		private BackgroundChoice $background,
		private ThemeService $themes,
		private IUserSession $session,
		private IInitialState $initialState,
	) {
	}

	public function getForm(): TemplateResponse {
		$user = $this->session->getUser();
		$uid = $user?->getUID() ?? '';
		$this->initialState->provideInitialState('personal', [
			'about' => $this->about->info(false),
			'values' => $this->settings->userValues($uid, false),
			'writable' => $this->settings->userWritableKeys(),
			'locked' => $this->settings->lockedKeys(),
			...$this->settings->presetSources($uid),
			'background' => $this->background->for($user),
			'userThemingDisabled' => $this->background->userThemingDisabled(),
			'hasTheme' => $this->themes->hasTheme(),
			'inGroup' => $user !== null && $this->access->inEnabledGroup($user),
			'features' => [
				'shortcuts' => (bool)$this->settings->adminValue('feature_shortcuts'),
				'continuity' => (bool)$this->settings->adminValue('feature_continuity'),
			],
		]);
		Util::addTranslations(Application::APP_ID);
		Util::addStyle(Application::APP_ID, 'nxenhancer-personal');
		Util::addScript(Application::APP_ID, 'nxenhancer-personal');
		return new TemplateResponse(Application::APP_ID, 'settings', ['id' => 'nxenhancer-personal']);
	}

	public function getSection(): ?string {
		$user = $this->session->getUser();
		return $user !== null && $this->access->inEnabledGroup($user) ? 'theming' : null;
	}

	public function getPriority(): int {
		return 80;
	}
}
