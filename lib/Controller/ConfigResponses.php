<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Controller;

use OCA\NxEnhancer\Config\InvalidSettingException;
use OCA\NxEnhancer\Config\Schema;
use OCA\NxEnhancer\Config\Setting;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\DataResponse;

/**
 * Shared helpers for the configuration controllers.
 */
trait ConfigResponses {
	/**
	 * @param list<string> $keys
	 * @return array<string, array<string, mixed>>
	 */
	private static function describe(array $keys): array {
		$out = [];
		foreach ($keys as $key) {
			$s = Schema::get($key);
			if ($s instanceof Setting) {
				$rules = array_intersect_key($s->rules, array_flip(['min', 'max', 'maxLength', 'maxItems', 'itemEnum', 'valueEnum']));
				$out[$key] = ['type' => $s->type->getDefinition(), 'default' => $s->default, 'scope' => $s->scope->value, 'section' => $s->section, 'rules' => $rules];
			}
		}
		return $out;
	}

	private static function invalid(InvalidSettingException $e): DataResponse {
		return new DataResponse(['key' => $e->key, 'message' => $e->getMessage()], Http::STATUS_BAD_REQUEST);
	}

	/**
	 * @param array<string, mixed> $values
	 * @param list<string> $keys
	 * @return array<string, mixed>
	 */
	private static function only(array $values, array $keys): array {
		return array_intersect_key($values, array_flip($keys));
	}
}
