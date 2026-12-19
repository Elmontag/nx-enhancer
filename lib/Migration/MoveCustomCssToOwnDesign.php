<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Migration;

use OCA\NxEnhancer\AppInfo\Application;
use OCA\NxEnhancer\Config\Schema;
use OCA\NxEnhancer\Service\ThemeService;
use OCP\IAppConfig;
use OCP\IConfig;
use OCP\L10N\IFactory;
use OCP\Migration\IOutput;
use OCP\Migration\IRepairStep;

/**
 * Up to 1.2, custom CSS always came after the chosen template, so choosing another template
 * showed nothing new. Since 1.3 that pair becomes an own design (same template as base, same CSS)
 * and stays chosen: the instance looks exactly as before, and switching designs works.
 * Runs once; the custom CSS field is free afterwards for a supplement to every design.
 */
class MoveCustomCssToOwnDesign implements IRepairStep {
	public const DONE = 'theme_own_migrated';

	public function __construct(
		private IAppConfig $appConfig,
		private ThemeService $themes,
		private IFactory $l10n,
		private IConfig $config,
	) {
	}

	public function getName(): string {
		return 'Turn the custom CSS into an own design';
	}

	public function run(IOutput $output): void {
		$app = Application::APP_ID;
		if ($this->appConfig->getValueBool($app, self::DONE)) {
			return;
		}
		$css = $this->appConfig->getValueString($app, 'theme_custom_css', '', true);
		if (trim($css) !== '') {
			$base = $this->appConfig->getValueString($app, 'theme_template', '');
			$id = Schema::OWN_DESIGN_PREFIX . bin2hex(random_bytes(6));
			$this->appConfig->setValueArray($app, 'theme_own', [
				['id' => $id, 'name' => $this->name(), 'base' => $this->themes->template($base) !== null ? $base : '', 'css' => $css],
			], true);
			$this->appConfig->setValueString($app, 'theme_template', $id);
			$this->appConfig->setValueString($app, 'theme_custom_css', '', true);
		}
		$this->appConfig->setValueBool($app, self::DONE, true);
	}

	/** Runs on the command line, without a person: in the language of the instance. */
	private function name(): string {
		$lang = $this->config->getSystemValueString('default_language', '');
		return $this->l10n->get(Application::APP_ID, $lang !== '' ? $lang : null)->t('Own design');
	}
}
