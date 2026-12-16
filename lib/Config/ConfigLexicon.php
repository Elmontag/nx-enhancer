<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Config;

use OCP\Config\Lexicon\Entry;
use OCP\Config\Lexicon\ILexicon;
use OCP\Config\Lexicon\Strictness;

/**
 * Declares all keys to Nextcloud (types, defaults, descriptions for occ).
 */
class ConfigLexicon implements ILexicon {
	public function getStrictness(): Strictness {
		return Strictness::NOTICE;
	}

	public function getAppConfigs(): array {
		return array_values(array_map(self::entry(...), array_filter(Schema::all(), static fn (Setting $s): bool => $s->scope->inAppConfig())));
	}

	public function getUserConfigs(): array {
		return array_values(array_map(self::entry(...), array_filter(Schema::all(), static fn (Setting $s): bool => $s->scope->inUserConfig())));
	}

	private static function entry(Setting $s): Entry {
		return new Entry(key: $s->key, type: $s->type, defaultRaw: $s->default, definition: $s->definition, lazy: $s->lazy);
	}
}
