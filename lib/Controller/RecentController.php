<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Controller;

use OCA\NxEnhancer\Config\InvalidSettingException;
use OCA\NxEnhancer\Config\SettingsService;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\ApiRoute;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\UserRateLimit;
use OCP\AppFramework\Http\DataResponse;
use OCP\AppFramework\OCSController;
use OCP\AppFramework\Utility\ITimeFactory;
use OCP\IRequest;
use OCP\IUserSession;

/**
 * Recently opened pages of the signed-in person, across their devices. Entries are
 * merged here on the server, so two devices never overwrite each other's history.
 * Nothing is stored or shown while the feature is off, for the instance or for the person
 * (`SettingsService::keepsRecent()`).
 */
class RecentController extends OCSController {
	public const MAX = 20;

	public function __construct(
		string $appName,
		IRequest $request,
		private SettingsService $settings,
		private IUserSession $session,
		private ITimeFactory $time,
	) {
		parent::__construct($appName, $request);
	}

	#[NoAdminRequired]
	#[ApiRoute(verb: 'GET', url: '/api/v1/user/recent')]
	public function list(): DataResponse {
		$uid = $this->session->getUser()?->getUID();
		if ($uid === null) {
			return new DataResponse([], Http::STATUS_UNAUTHORIZED);
		}
		return new DataResponse(['pages' => $this->pages($uid)]);
	}

	#[NoAdminRequired]
	#[UserRateLimit(limit: 60, period: 60)]
	#[ApiRoute(verb: 'POST', url: '/api/v1/user/recent')]
	public function add(string $path = '', string $title = '', string $app = '', string $device = 'desktop'): DataResponse {
		$uid = $this->session->getUser()?->getUID();
		if ($uid === null) {
			return new DataResponse([], Http::STATUS_UNAUTHORIZED);
		}
		if (!$this->settings->keepsRecent($uid)) {
			return new DataResponse(['pages' => []]);
		}
		$values = $this->settings->userValues($uid);
		$entry = ['path' => $path, 'title' => mb_substr(trim($title), 0, 120) ?: '…', 'app' => $app, 't' => $this->time->getTime(), 'device' => $device];
		$list = array_values(array_filter((array)$values['recent_pages'], static fn (array $p): bool => ($p['path'] ?? '') !== $path));
		array_unshift($list, $entry);
		try {
			$this->settings->setUser($uid, ['recent_pages' => array_slice($list, 0, self::MAX)]);
		} catch (InvalidSettingException $e) {
			return new DataResponse(['key' => $e->key, 'message' => $e->getMessage()], Http::STATUS_BAD_REQUEST);
		}
		return new DataResponse(['pages' => $this->pages($uid)]);
	}

	#[NoAdminRequired]
	#[UserRateLimit(limit: 10, period: 60)]
	#[ApiRoute(verb: 'DELETE', url: '/api/v1/user/recent')]
	public function clear(): DataResponse {
		$uid = $this->session->getUser()?->getUID();
		if ($uid === null) {
			return new DataResponse([], Http::STATUS_UNAUTHORIZED);
		}
		$this->settings->setUser($uid, ['recent_pages' => []]);
		return new DataResponse(['pages' => []]);
	}

	/** @return list<array<string, mixed>> */
	private function pages(string $uid): array {
		return $this->settings->keepsRecent($uid) ? array_values((array)$this->settings->userValues($uid)['recent_pages']) : [];
	}
}
