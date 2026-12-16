<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Service;

use OCP\Config\IUserConfig;
use OCP\IAppConfig;
use OCP\IUser;

/**
 * Which background a person sees. Nextcloud's CSS does not tell its default picture from a
 * chosen one, so theme templates need this answer from the server:
 *  1. the person's own choice, unless the administration switched user theming off,
 *  2. the administration's choice (own picture, or background removed),
 *  3. the scene of the theme template (SCENE).
 */
class BackgroundChoice {
	public const SCENE = '';
	public const IMAGE = 'image';
	public const COLOR = 'color';
	public const NONE = 'none';

	private const THEMING = 'theming';

	public function __construct(
		private IAppConfig $appConfig,
		private IUserConfig $userConfig,
	) {
	}

	/** @return self::* value of the theme-bg meta element, empty for the template's scene */
	public function for(?IUser $user): string {
		if ($user !== null && !$this->userThemingDisabled()) {
			$own = $this->ofUser($user->getUID());
			if ($own !== self::SCENE) {
				return $own;
			}
		}
		return $this->ofAdministration();
	}

	public function userThemingDisabled(): bool {
		try {
			// @nc-compat 34-35: config key of the theming app, the OCP API offers no getter
			return $this->appConfig->getValueBool(self::THEMING, 'disable-user-theming');
		} catch (\Throwable) {
			// stored with another type by an older release
			return in_array($this->appConfig->getValueString(self::THEMING, 'disable-user-theming'), ['yes', 'true', '1'], true);
		}
	}

	private function ofUser(string $uid): string {
		// @nc-compat 34-35: user values of the theming app: default, custom, color or the name of a shipped picture
		$image = $this->userConfig->getValueString($uid, self::THEMING, 'background_image', 'default');
		return match ($image) {
			'', 'default' => self::SCENE,
			// "Remove background" keeps no color, "Plain background" stores the chosen one
			'color' => $this->userConfig->getValueString($uid, self::THEMING, 'background_color') === '' ? self::NONE : self::COLOR,
			default => self::IMAGE,
		};
	}

	private function ofAdministration(): string {
		// @nc-compat 34-35: empty (never set), "backgroundColor" (removed) or the mime type of the uploaded picture
		return match ($this->appConfig->getValueString(self::THEMING, 'backgroundMime')) {
			'' => self::SCENE,
			'backgroundColor' => self::NONE,
			default => self::IMAGE,
		};
	}
}
