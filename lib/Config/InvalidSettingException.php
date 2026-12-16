<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Config;

class InvalidSettingException extends \InvalidArgumentException {
	public function __construct(
		public readonly string $key,
		string $reason,
	) {
		parent::__construct($key . ': ' . $reason);
	}
}
