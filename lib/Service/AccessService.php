<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Service;

use OCA\NxEnhancer\Config\SettingsService;
use OCP\IGroupManager;
use OCP\IUser;

/**
 * Decides whether the enhanced interface is active for a user.
 */
class AccessService {
	public function __construct(
		private SettingsService $settings,
		private IGroupManager $groups,
	) {
	}

	public function isEnabledFor(IUser $user): bool {
		if (!$this->inEnabledGroup($user)) {
			return false;
		}
		if ($this->settings->adminValue('allow_optout') && $this->settings->userValues($user->getUID())['optout'] === true) {
			return false;
		}
		return true;
	}

	public function inEnabledGroup(IUser $user): bool {
		$allowed = (array)$this->settings->adminValue('enabled_groups');
		if ($allowed === []) {
			return true;
		}
		return array_intersect($allowed, $this->groups->getUserGroupIds($user)) !== [];
	}

	public function isAdmin(IUser $user): bool {
		return $this->groups->isAdmin($user->getUID());
	}
}
