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
	/** What may stay of a query; the same list as KEEP in recent.ts. */
	public const KEEP = ['dir', 'fileid', 'openfile', 'opendetails', 'view'];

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
		$path = self::trimmed($path);
		$entry = ['path' => $path, 'title' => mb_substr(trim($title), 0, 120) ?: '…', 'app' => $app, 't' => $this->time->getTime(), 'device' => $device];
		$list = array_values(array_filter($this->pages($uid), static fn (array $p): bool => ($p['path'] ?? '') !== $path));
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

	/**
	 * The address without what somebody typed: apps put search terms or a whole prepared
	 * mail into the query. Only the folder and the open file stay.
	 */
	public static function trimmed(string $path): string {
		[$rest, $hash] = array_pad(explode('#', $path, 2), 2, '');
		[$base, $query] = array_pad(explode('?', $rest, 2), 2, '');
		$parts = array_filter(explode('&', $query), static fn (string $p): bool => in_array(urldecode(explode('=', $p, 2)[0]), self::KEEP, true));
		$hash = explode('?', $hash, 2)[0];
		return $base . ($parts === [] ? '' : '?' . implode('&', $parts)) . ($hash === '' ? '' : '#' . $hash);
	}

	/**
	 * Entries of earlier versions are trimmed as well; the next page opened stores them that way.
	 *
	 * @return list<array<string, mixed>>
	 */
	private function pages(string $uid): array {
		if (!$this->settings->keepsRecent($uid)) {
			return [];
		}
		$pages = [];
		foreach ((array)$this->settings->userValues($uid)['recent_pages'] as $p) {
			$p['path'] = self::trimmed((string)($p['path'] ?? ''));
			$pages[$p['path']] ??= $p;
		}
		return array_values($pages);
	}
}
