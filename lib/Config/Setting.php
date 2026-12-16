<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Config;

use OCP\Config\ValueType;

/**
 * Declarative description of one setting. Validation, the config lexicon,
 * the APIs and the settings pages all derive from this definition.
 */
final class Setting {
	/**
	 * @param array{
	 *   min?: int, max?: int, maxLength?: int, enum?: list<string>,
	 *   maxItems?: int, itemPattern?: string, itemEnum?: list<string>, itemMaxLength?: int,
	 *   map?: bool, valueEnum?: list<string>
	 * } $rules
	 * @param string $section admin settings page group (rail, palette, media, dashboard, theme, access)
	 */
	public function __construct(
		public readonly string $key,
		public readonly ValueType $type,
		public readonly string|int|bool|array $default,
		public readonly Scope $scope,
		public readonly string $definition,
		public readonly array $rules = [],
		public readonly bool $lazy = false,
		public readonly string $section = 'general',
	) {
	}
}
