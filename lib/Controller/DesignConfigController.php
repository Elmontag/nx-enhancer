<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Controller;

use OCA\NxEnhancer\Config\InvalidSettingException;
use OCA\NxEnhancer\Config\Schema;
use OCA\NxEnhancer\Config\SettingsService;
use OCA\NxEnhancer\Service\BackgroundChoice;
use OCA\NxEnhancer\Service\ThemeService;
use OCA\NxEnhancer\Settings\DesignSettings;
use OCP\AppFramework\Http\Attribute\ApiRoute;
use OCP\AppFramework\Http\Attribute\AuthorizedAdminSetting;
use OCP\AppFramework\Http\DataResponse;
use OCP\AppFramework\OCSController;
use OCP\IRequest;

/**
 * Theme settings (Administration → Theming). Separately delegable from the
 * interface settings, like Nextcloud's own theming.
 */
class DesignConfigController extends OCSController {
	use ConfigResponses;

	public function __construct(
		string $appName,
		IRequest $request,
		private SettingsService $settings,
		private ThemeService $themes,
		private BackgroundChoice $background,
	) {
		parent::__construct($appName, $request);
	}

	#[AuthorizedAdminSetting(settings: DesignSettings::class)]
	#[ApiRoute(verb: 'GET', url: '/api/v1/admin/theme')]
	public function get(): DataResponse {
		return new DataResponse([
			'values' => self::only($this->settings->adminValues(), Schema::themeKeys()),
			'templates' => array_values(array_map(fn (array $t): array => array_diff_key($t, ['file' => true, 'hash' => true]) + $this->themes->look($t['id']), $this->themes->templates())),
			'nextcloud' => $this->themes->nextcloud(),
			'version' => $this->themes->version(),
			'userThemingDisabled' => $this->background->userThemingDisabled(),
		]);
	}

	/**
	 * @param array<string, mixed> $values theme settings to change
	 */
	#[AuthorizedAdminSetting(settings: DesignSettings::class)]
	#[ApiRoute(verb: 'PUT', url: '/api/v1/admin/theme')]
	public function set(array $values = []): DataResponse {
		try {
			$this->settings->setAdmin($values, Schema::themeKeys());
		} catch (InvalidSettingException $e) {
			return self::invalid($e);
		}
		return $this->get();
	}
}
