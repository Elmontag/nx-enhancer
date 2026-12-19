<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Controller;

use OCA\NxEnhancer\AppInfo\Application;
use OCP\App\IAppManager;
use OCP\AppFramework\Http\Attribute\ApiRoute;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\DataResponse;
use OCP\AppFramework\OCSController;
use OCP\IRequest;

/**
 * The code of others in this app, with license and authors (written by tools/credits.mjs at build
 * time). Served here because web servers do not hand out .json files from app folders.
 */
class CreditsController extends OCSController {
	private const FILE = '/js/nxenhancer-credits.json';

	public function __construct(
		string $appName,
		IRequest $request,
		private IAppManager $appManager,
	) {
		parent::__construct($appName, $request);
	}

	#[NoAdminRequired]
	#[ApiRoute(verb: 'GET', url: '/api/v1/credits')]
	public function list(): DataResponse {
		$raw = @file_get_contents($this->appManager->getAppPath(Application::APP_ID) . self::FILE);
		$list = $raw === false ? [] : json_decode($raw, true);
		$out = [];
		foreach (is_array($list) ? array_slice($list, 0, 500) : [] as $c) {
			if (!is_array($c) || !is_string($c['name'] ?? null) || !is_string($c['license'] ?? null)) {
				continue;
			}
			$out[] = array_filter([
				'name' => mb_substr($c['name'], 0, 100),
				'version' => is_string($c['version'] ?? null) ? mb_substr($c['version'], 0, 40) : null,
				'license' => mb_substr($c['license'], 0, 100),
				'by' => is_string($c['by'] ?? null) ? mb_substr($c['by'], 0, 200) : '',
				'home' => is_string($c['home'] ?? null) && preg_match('#^https://[^\s"\'<>\\\\]{1,300}$#', $c['home']) === 1 ? $c['home'] : null,
			], static fn ($v) => $v !== null);
		}
		return new DataResponse($out);
	}
}
