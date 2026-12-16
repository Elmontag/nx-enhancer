<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Controller;

use OCA\NxEnhancer\Service\ShortcutIconService;
use OCA\NxEnhancer\Settings\AdminSettings;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\AuthorizedAdminSetting;
use OCP\AppFramework\Http\Attribute\FrontpageRoute;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\AppFramework\Http\Attribute\OpenAPI;
use OCP\AppFramework\Http\Attribute\UserRateLimit;
use OCP\AppFramework\Http\EmptyContentSecurityPolicy;
use OCP\AppFramework\Http\FileDisplayResponse;
use OCP\AppFramework\Http\JSONResponse;
use OCP\AppFramework\Http\Response;
use OCP\Files\SimpleFS\ISimpleFile;
use OCP\IRequest;
use OCP\IUserSession;

/**
 * Icons of shared shortcuts. Only the administration uploads; people only get the pictures
 * of shortcuts that are shared with them.
 */
#[OpenAPI(scope: OpenAPI::SCOPE_IGNORE)]
class ShortcutIconController extends Controller {
	public function __construct(
		string $appName,
		IRequest $request,
		private ShortcutIconService $icons,
		private IUserSession $session,
	) {
		parent::__construct($appName, $request);
	}

	#[AuthorizedAdminSetting(settings: AdminSettings::class)]
	#[UserRateLimit(limit: 60, period: 3600)]
	#[FrontpageRoute(verb: 'POST', url: '/admin/shortcut-icon')]
	public function upload(): JSONResponse {
		$file = $this->request->getUploadedFile('icon');
		if (!is_array($file) || ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK || !is_uploaded_file((string)$file['tmp_name'])
			|| (int)$file['size'] > ShortcutIconService::MAX_BYTES) {
			return new JSONResponse(['message' => 'too large'], Http::STATUS_BAD_REQUEST);
		}
		try {
			return new JSONResponse(['id' => $this->icons->add((string)file_get_contents((string)$file['tmp_name']))]);
		} catch (\InvalidArgumentException $e) {
			return new JSONResponse(['message' => $e->getMessage()], Http::STATUS_BAD_REQUEST);
		}
	}

	/** For the settings page: the administration sees every icon, whoever it is shared with. */
	#[AuthorizedAdminSetting(settings: AdminSettings::class)]
	#[NoCSRFRequired]
	#[FrontpageRoute(verb: 'GET', url: '/admin/shortcut-icon/{id}')]
	public function preview(string $id): Response {
		return self::show($this->icons->find($id));
	}

	#[NoAdminRequired]
	#[NoCSRFRequired]
	#[FrontpageRoute(verb: 'GET', url: '/shortcut-icon/{id}')]
	public function get(string $id): Response {
		$user = $this->session->getUser();
		return self::show($user === null ? null : $this->icons->forUser($user, $id));
	}

	private static function show(?ISimpleFile $file): Response {
		if ($file === null) {
			return new Response(Http::STATUS_NOT_FOUND);
		}
		$response = new FileDisplayResponse($file, Http::STATUS_OK, [
			'Content-Type' => str_ends_with($file->getName(), '.svg') ? 'image/svg+xml' : 'image/png',
			'X-Content-Type-Options' => 'nosniff',
		]);
		// opened on its own, an SVG is a document: it may style itself and nothing else
		$policy = new EmptyContentSecurityPolicy();
		$policy->allowInlineStyle(true);
		$response->setContentSecurityPolicy($policy);
		// the id changes with every upload
		$response->cacheFor(31536000, false, true);
		return $response;
	}
}
