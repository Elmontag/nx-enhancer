<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Service;

use OCA\NxEnhancer\AppInfo\Application;
use OCP\App\IAppManager;

/**
 * What the footer of the settings shows: version, where the source is (AGPL §13) and, for the
 * administration only, the donation link. Both addresses come from appinfo/info.xml, so they
 * change with a release, not in code.
 */
class AboutService {
	public function __construct(
		private IAppManager $appManager,
	) {
	}

	/** @return array{version: string, source: ?string, donation: ?array{url: string, title: string}} */
	public function info(bool $admin): array {
		$info = $this->appManager->getAppInfo(Application::APP_ID) ?? [];
		$repo = is_string($info['repository'] ?? null) ? $info['repository'] : ($info['repository']['@value'] ?? null);
		return [
			'version' => $this->appManager->getAppVersion(Application::APP_ID),
			'source' => self::https(is_string($repo) ? preg_replace('/\.git$/', '', $repo) : null) ?? self::https($info['website'] ?? null),
			'donation' => $admin ? self::donation($info['donation'] ?? null) : null,
		];
	}

	/**
	 * The first donation link; one <donation> is parsed as an object, several as a list.
	 *
	 * @return ?array{url: string, title: string}
	 */
	public static function donation(mixed $raw): ?array {
		$list = is_array($raw) && array_is_list($raw) ? $raw : [$raw];
		foreach ($list as $d) {
			$url = self::https(is_string($d) ? $d : ($d['@value'] ?? null));
			if ($url !== null) {
				$title = is_array($d) && is_string($d['@attributes']['title'] ?? null) ? $d['@attributes']['title'] : '';
				return ['url' => $url, 'title' => mb_substr($title, 0, 40)];
			}
		}
		return null;
	}

	private static function https(mixed $url): ?string {
		return is_string($url) && strlen($url) <= 500 && preg_match('#^https://[^\s"\'<>\\\\]+$#', $url) === 1 ? $url : null;
	}
}
