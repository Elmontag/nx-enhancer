<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Config;

/**
 * Where a setting lives and who may write it.
 *
 * ADMIN  – app config only; written by (delegated) administrators.
 * USER   – user config only; written by the user for their own account.
 * PRESET – the administrator sets the default in app config, users may
 *          override it in their user config unless the key is locked.
 */
enum Scope: string {
	case ADMIN = 'admin';
	case USER = 'user';
	case PRESET = 'preset';

	public function inAppConfig(): bool {
		return $this !== self::USER;
	}

	public function inUserConfig(): bool {
		return $this !== self::ADMIN;
	}
}
