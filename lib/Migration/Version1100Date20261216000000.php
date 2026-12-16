<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Migration;

use Closure;
use OCP\Config\IUserConfig;
use OCP\Config\ValueType;
use OCP\Migration\IOutput;
use OCP\Migration\SimpleMigrationStep;

/**
 * 1.0 showed the timeline, the next events and the tasks in one widget. Since 1.1 they are
 * three; dashboards that had "Today" get the two others next to it, so nothing disappears.
 * A versioned migration runs once: widgets a person removes later stay removed.
 */
class Version1100Date20261216000000 extends SimpleMigrationStep {
	private const TODAY = 'nxenhancer-today';
	private const SPLIT = ['nxenhancer-upcoming', 'nxenhancer-tasks'];

	public function __construct(
		private IUserConfig $userConfig,
	) {
	}

	public function name(): string {
		return 'Add the widgets "Upcoming events" and "Tasks" next to "Today"';
	}

	public function postSchemaChange(IOutput $output, Closure $schemaClosure, array $options): void {
		// @nc-compat 34-35: the dashboard app keeps the layout as a comma separated user value
		foreach ($this->userConfig->getValuesByUsers('dashboard', 'layout', ValueType::STRING) as $uid => $layout) {
			$new = self::split((string)$layout);
			if ($new !== $layout) {
				$this->userConfig->setValueString((string)$uid, 'dashboard', 'layout', $new);
			}
		}
	}

	public static function split(string $layout): string {
		$ids = explode(',', $layout);
		$at = array_search(self::TODAY, $ids, true);
		if ($at === false) {
			return $layout;
		}
		// Today and Quick capture fill one row; keep them together
		$at += ($ids[$at + 1] ?? '') === 'nxenhancer-capture' ? 1 : 0;
		array_splice($ids, $at + 1, 0, array_values(array_diff(self::SPLIT, $ids)));
		return implode(',', $ids);
	}
}
