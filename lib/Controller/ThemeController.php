<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Controller;

use OCA\NxEnhancer\Service\ThemeService;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\AnonRateLimit;
use OCP\AppFramework\Http\Attribute\FrontpageRoute;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\AppFramework\Http\Attribute\OpenAPI;
use OCP\AppFramework\Http\Attribute\PublicPage;
use OCP\AppFramework\Http\DataDisplayResponse;
use OCP\IRequest;

/**
 * Serves the active theme (template plus custom CSS) as a stylesheet.
 * Public because the login page is themed, too; it only ever returns CSS the
 * administrator configured and never takes file names from the request.
 */
#[OpenAPI(scope: OpenAPI::SCOPE_IGNORE)]
class ThemeController extends Controller {
	public function __construct(
		string $appName,
		IRequest $request,
		private ThemeService $themes,
	) {
		parent::__construct($appName, $request);
	}

	#[PublicPage]
	#[NoCSRFRequired]
	#[AnonRateLimit(limit: 120, period: 60)]
	#[FrontpageRoute(verb: 'GET', url: '/theme.css')]
	public function css(string $v = ''): DataDisplayResponse {
		$version = $this->themes->version();
		$response = new DataDisplayResponse($this->themes->css(), Http::STATUS_OK, [
			'Content-Type' => 'text/css; charset=utf-8',
			'X-Content-Type-Options' => 'nosniff',
		]);
		$response->setETag($version);
		if ($v === $version) {
			$response->cacheFor(31536000, true, true);
		} else {
			$response->cacheFor(0);
		}
		return $response;
	}
}
