<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Migration;

use OCA\NxEnhancer\AppInfo\Application;
use OCA\NxEnhancer\Service\ThemeService;
use OCP\IAppConfig;
use OCP\Migration\IOutput;
use OCP\Migration\IRepairStep;

/**
 * On first installation the default template "Wolkenblau" is switched on, so the
 * interface fits together right away. An existing choice (also "none") is never
 * touched, and the settings of the Theming app stay as they are.
 */
class ActivateDefaultTheme implements IRepairStep {
	public const DEFAULT_TEMPLATE = 'wolkenblau';

	public function __construct(
		private IAppConfig $appConfig,
		private ThemeService $themes,
	) {
	}

	public function getName(): string {
		return 'Activate the default theme template of NX Enhancer';
	}

	public function run(IOutput $output): void {
		if ($this->appConfig->hasKey(Application::APP_ID, 'theme_template')) {
			$output->info('Theme template already chosen, nothing to do');
			return;
		}
		if ($this->themes->template(self::DEFAULT_TEMPLATE) === null) {
			$output->warning('Default theme template missing');
			return;
		}
		$this->appConfig->setValueString(Application::APP_ID, 'theme_template', self::DEFAULT_TEMPLATE);
		$output->info('Default theme template "' . self::DEFAULT_TEMPLATE . '" activated');
	}
}
