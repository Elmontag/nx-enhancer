<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Migration;

use OCA\NxEnhancer\AppInfo\Application;
use OCP\IAppConfig;
use OCP\Migration\IOutput;
use OCP\Migration\IRepairStep;

/**
 * Theme templates that got a new name keep being used: an instance that had chosen one under
 * its old id gets the new id. Runs after every update and changes nothing once it is done.
 */
class RenameThemeTemplates implements IRepairStep {
	/** old id → new id (1.3.0: Lyra became Sternwarte) */
	public const RENAMED = ['lyra' => 'sternwarte'];

	public function __construct(
		private IAppConfig $appConfig,
	) {
	}

	public function getName(): string {
		return 'Keep a renamed theme template chosen';
	}

	public function run(IOutput $output): void {
		$id = $this->appConfig->getValueString(Application::APP_ID, 'theme_template', '');
		if (isset(self::RENAMED[$id])) {
			$this->appConfig->setValueString(Application::APP_ID, 'theme_template', self::RENAMED[$id]);
		}
	}
}
