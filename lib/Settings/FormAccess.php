<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Settings;

use OCA\NxEnhancer\AppInfo\Application;
use OCP\IUserSession;
use OCP\Settings\IManager;

/**
 * Which of the two administration forms the current account may use: all of them for
 * administrators, only the delegated ones for others. Both forms show the same page;
 * it leaves out what the account may not change (the server checks again on every write).
 */
class FormAccess {
	public function __construct(
		private IManager $manager,
		private IUserSession $session,
	) {
	}

	/** @return array{interface: bool, design: bool} */
	public function forms(): array {
		$user = $this->session->getUser();
		$can = ['interface' => false, 'design' => false];
		if ($user === null) {
			return $can;
		}
		foreach ($this->manager->getAllowedAdminSettings(Application::APP_ID, $user) as $forms) {
			foreach ((array)$forms as $form) {
				if ($form instanceof AdminSettings) {
					$can['interface'] = true;
				} elseif ($form instanceof DesignSettings) {
					$can['design'] = true;
				}
			}
		}
		return $can;
	}
}
