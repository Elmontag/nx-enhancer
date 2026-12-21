<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Controller;

use OCA\NxEnhancer\Service\ManifestService;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\FrontpageRoute;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\AppFramework\Http\Attribute\OpenAPI;
use OCP\AppFramework\Http\Attribute\PublicPage;
use OCP\AppFramework\Http\DataDisplayResponse;
use OCP\AppFramework\Http\JSONResponse;
use OCP\AppFramework\Http\Response;
use OCP\IRequest;
use OCP\IUserSession;

/**
 * The web app manifest of the whole cloud and its icons (Service/ManifestService). Public
 * like Nextcloud's own: browsers fetch both on their own, also after the session ended.
 * Nothing in them is private except the shortcuts, which only the person gets.
 */
#[OpenAPI(scope: OpenAPI::SCOPE_IGNORE)]
class ManifestController extends Controller {
	public function __construct(
		string $appName,
		IRequest $request,
		private ManifestService $manifest,
		private IUserSession $session,
	) {
		parent::__construct($appName, $request);
	}

	#[PublicPage]
	#[NoCSRFRequired]
	#[FrontpageRoute(verb: 'GET', url: '/manifest.webmanifest')]
	public function manifest(): JSONResponse {
		$user = $this->session->getUser();
		$response = new JSONResponse($this->manifest->manifest($user));
		$response->addHeader('Content-Type', 'application/manifest+json; charset=utf-8');
		// the shortcuts are personal: only the browser of the person may keep it
		$response->cacheFor(3600, $user === null);
		$response->addHeader('Vary', 'Cookie');
		return $response;
	}

	#[PublicPage]
	#[NoCSRFRequired]
	#[FrontpageRoute(verb: 'GET', url: '/app-icon/{size}.png', requirements: ['size' => '\d{2,4}'])]
	public function icon(int $size, int $maskable = 0): Response {
		try {
			$png = $this->manifest->icon($size, $maskable === 1);
		} catch (\InvalidArgumentException) {
			return new Response(Http::STATUS_NOT_FOUND);
		}
		$response = new DataDisplayResponse($png, Http::STATUS_OK, ['Content-Type' => 'image/png', 'X-Content-Type-Options' => 'nosniff']);
		// the address carries the look of the cloud (?v=): it can be kept for good
		$response->cacheFor(31536000, true, true);
		return $response;
	}
}
