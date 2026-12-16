<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Controller;

use OCA\NxEnhancer\Config\InvalidSettingException;
use OCA\NxEnhancer\Config\SettingsService;
use OCA\NxEnhancer\Service\BackgroundChoice;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\ApiRoute;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\UserRateLimit;
use OCP\AppFramework\Http\DataResponse;
use OCP\AppFramework\OCSController;
use OCP\IRequest;
use OCP\IUserSession;

/**
 * Personal settings. A user can only ever read and write their own values,
 * and only keys the administrator left open to them.
 */
class UserConfigController extends OCSController {
	public function __construct(
		string $appName,
		IRequest $request,
		private SettingsService $settings,
		private IUserSession $session,
		private BackgroundChoice $background,
	) {
		parent::__construct($appName, $request);
	}

	#[NoAdminRequired]
	#[ApiRoute(verb: 'GET', url: '/api/v1/user/config')]
	public function get(): DataResponse {
		$uid = $this->uid();
		if ($uid === null) {
			return new DataResponse([], Http::STATUS_UNAUTHORIZED);
		}
		return new DataResponse([
			'values' => $this->settings->userValues($uid),
			'writable' => $this->settings->userWritableKeys(),
			'locked' => $this->settings->lockedKeys(),
		]);
	}

	/** Which background counts for the caller; asked after a change on Nextcloud's appearance page */
	#[NoAdminRequired]
	#[ApiRoute(verb: 'GET', url: '/api/v1/user/background')]
	public function background(): DataResponse {
		$user = $this->session->getUser();
		return $user === null
			? new DataResponse([], Http::STATUS_UNAUTHORIZED)
			: new DataResponse(['background' => $this->background->for($user)]);
	}

	/**
	 * @param array<string, mixed> $values settings to change; null resets a preset
	 */
	#[NoAdminRequired]
	#[UserRateLimit(limit: 120, period: 60)]
	#[ApiRoute(verb: 'PUT', url: '/api/v1/user/config')]
	public function set(array $values = []): DataResponse {
		$uid = $this->uid();
		if ($uid === null) {
			return new DataResponse([], Http::STATUS_UNAUTHORIZED);
		}
		try {
			return new DataResponse(['values' => $this->settings->setUser($uid, $values)]);
		} catch (InvalidSettingException $e) {
			return new DataResponse(['key' => $e->key, 'message' => $e->getMessage()], Http::STATUS_BAD_REQUEST);
		}
	}

	#[NoAdminRequired]
	#[UserRateLimit(limit: 10, period: 60)]
	#[ApiRoute(verb: 'DELETE', url: '/api/v1/user/config')]
	public function reset(): DataResponse {
		$uid = $this->uid();
		if ($uid === null) {
			return new DataResponse([], Http::STATUS_UNAUTHORIZED);
		}
		$this->settings->resetUser($uid);
		return $this->get();
	}

	private function uid(): ?string {
		return $this->session->getUser()?->getUID();
	}
}
