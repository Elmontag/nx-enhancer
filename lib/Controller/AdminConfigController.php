<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Controller;

use OCA\NxEnhancer\Config\InvalidSettingException;
use OCA\NxEnhancer\Config\Schema;
use OCA\NxEnhancer\Config\Scope;
use OCA\NxEnhancer\Config\Setting;
use OCA\NxEnhancer\Config\SettingsService;
use OCA\NxEnhancer\Service\ShortcutIconService;
use OCA\NxEnhancer\Settings\AdminSettings;
use OCP\AppFramework\Http\Attribute\ApiRoute;
use OCP\AppFramework\Http\Attribute\AuthorizedAdminSetting;
use OCP\AppFramework\Http\DataResponse;
use OCP\AppFramework\OCSController;
use OCP\IRequest;

/**
 * Administrative settings of the interface (not the theme). Available to
 * administrators and to admins delegated for this settings section.
 */
class AdminConfigController extends OCSController {
	use ConfigResponses;

	public function __construct(
		string $appName,
		IRequest $request,
		private SettingsService $settings,
		private ShortcutIconService $icons,
	) {
		parent::__construct($appName, $request);
	}

	/** @return list<string> */
	public static function keys(): array {
		$keys = array_map(static fn (Setting $s): string => $s->key, Schema::byScope(Scope::ADMIN, Scope::PRESET));
		return array_values(array_diff($keys, Schema::themeKeys()));
	}

	#[AuthorizedAdminSetting(settings: AdminSettings::class)]
	#[ApiRoute(verb: 'GET', url: '/api/v1/admin/config')]
	public function get(): DataResponse {
		return new DataResponse([
			'values' => self::only($this->settings->adminValues(), self::keys()),
			'schema' => self::describe(self::keys()),
		]);
	}

	/**
	 * @param array<string, mixed> $values settings to change
	 */
	#[AuthorizedAdminSetting(settings: AdminSettings::class)]
	#[ApiRoute(verb: 'PUT', url: '/api/v1/admin/config')]
	public function set(array $values = []): DataResponse {
		$icons = array_key_exists('shared_shortcuts', $values) ? $this->icons->used() : null;
		try {
			$this->settings->setAdmin($values, self::keys());
		} catch (InvalidSettingException $e) {
			return self::invalid($e);
		}
		if ($icons !== null) {
			// the pictures of deleted or changed shortcuts go with them
			$this->icons->prune($icons);
		}
		return new DataResponse(['values' => self::only($this->settings->adminValues(), self::keys())]);
	}
}
