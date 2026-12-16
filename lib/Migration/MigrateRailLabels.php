<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Migration;

use OCA\NxEnhancer\AppInfo\Application;
use OCP\Config\IUserConfig;
use OCP\Config\ValueType;
use OCP\IAppConfig;
use OCP\Migration\IOutput;
use OCP\Migration\IRepairStep;

/**
 * 1.0 knew "names under the rail icons" as a switch (rail_labels). Since 1.1 there are
 * three ways (rail_names: never, hover, always). On becomes "always"; a choice of "off"
 * only matters where the administration had switched names on, there it becomes "never".
 */
class MigrateRailLabels implements IRepairStep {
	private const OLD = 'rail_labels';
	private const NEW = 'rail_names';

	public function __construct(
		private IAppConfig $appConfig,
		private IUserConfig $userConfig,
	) {
	}

	public function getName(): string {
		return 'Carry the app name setting of the rail over';
	}

	public function run(IOutput $output): void {
		$app = Application::APP_ID;
		$default = $this->appConfig->hasKey($app, self::OLD) && $this->appConfig->getValueBool($app, self::OLD);
		if ($default && !$this->appConfig->hasKey($app, self::NEW)) {
			$this->appConfig->setValueString($app, self::NEW, 'always');
		}
		$locked = $this->appConfig->getValueArray($app, 'locked_keys');
		if (in_array(self::OLD, $locked, true)) {
			$this->appConfig->setValueArray($app, 'locked_keys', array_values(array_unique(array_map(static fn ($k) => $k === self::OLD ? self::NEW : $k, $locked))));
		}
		foreach ($this->userConfig->getValuesByUsers($app, self::OLD, ValueType::BOOL) as $uid => $on) {
			if (($on || $default) && !$this->userConfig->hasKey((string)$uid, $app, self::NEW)) {
				$this->userConfig->setValueString((string)$uid, $app, self::NEW, $on ? 'always' : 'never');
			}
		}
		$this->userConfig->deleteKey($app, self::OLD);
		$this->appConfig->deleteKey($app, self::OLD);
	}
}
