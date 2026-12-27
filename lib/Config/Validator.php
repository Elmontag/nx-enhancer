<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Config;

use OCA\NxEnhancer\Service\ThemeService;
use OCP\Config\ValueType;

/**
 * Strict validation of incoming values against the schema. Nothing is coerced
 * silently except integral numbers sent as JSON numbers; unknown shapes fail.
 */
class Validator {
	public function __construct(
		private ThemeService $themes,
	) {
	}

	public function validate(Setting $s, mixed $value): string|int|bool|array {
		$r = $s->rules;
		switch ($s->type) {
			case ValueType::BOOL:
				if (!is_bool($value)) {
					throw new InvalidSettingException($s->key, 'expected boolean');
				}
				return $value;
			case ValueType::INT:
				if (!is_int($value)) {
					throw new InvalidSettingException($s->key, 'expected integer');
				}
				if ((isset($r['min']) && $value < $r['min']) || (isset($r['max']) && $value > $r['max'])) {
					throw new InvalidSettingException($s->key, 'out of range');
				}
				return $value;
			case ValueType::STRING:
				return $this->string($s, $value);
			case ValueType::ARRAY:
				if (isset($r['records'])) {
					return $this->records($s, $value);
				}
				return ($r['map'] ?? false) ? $this->map($s, $value) : $this->list($s, $value);
			default:
				throw new InvalidSettingException($s->key, 'unsupported type');
		}
	}

	private function string(Setting $s, mixed $value): string {
		$r = $s->rules;
		if (!is_string($value) || !mb_check_encoding($value, 'UTF-8') || str_contains($value, "\0")) {
			throw new InvalidSettingException($s->key, 'expected UTF-8 text');
		}
		if (isset($r['maxLength']) && strlen($value) > $r['maxLength']) {
			throw new InvalidSettingException($s->key, 'too long');
		}
		if (isset($r['enum']) && !in_array($value, $r['enum'], true)) {
			throw new InvalidSettingException($s->key, 'not allowed');
		}
		if (($r['themeId'] ?? false) && $value !== '' && $this->themes->template($value) === null && $this->themes->ownDesign($value) === null) {
			throw new InvalidSettingException($s->key, 'unknown template');
		}
		if (($r['css'] ?? false) && ($problem = $this->themes->cssProblem($value)) !== null) {
			throw new InvalidSettingException($s->key, $problem);
		}
		return $value;
	}

	/** @return list<string> */
	private function list(Setting $s, mixed $value): array {
		if (!is_array($value) || !array_is_list($value)) {
			throw new InvalidSettingException($s->key, 'expected list');
		}
		$this->count($s, $value);
		$out = [];
		foreach ($value as $item) {
			$this->item($s, $item);
			if (!in_array($item, $out, true)) {
				$out[] = $item;
			}
		}
		return $out;
	}

	/** @return array<string, string> */
	private function map(Setting $s, mixed $value): array {
		if (!is_array($value) || ($value !== [] && array_is_list($value))) {
			throw new InvalidSettingException($s->key, 'expected object');
		}
		$this->count($s, $value);
		$out = [];
		foreach ($value as $k => $v) {
			$this->item($s, (string)$k);
			if (!is_string($v) || !in_array($v, $s->rules['valueEnum'] ?? [], true)) {
				throw new InvalidSettingException($s->key, 'value not allowed');
			}
			$out[(string)$k] = $v;
		}
		return $out;
	}

	/**
	 * A list of small objects with a fixed set of fields. Field rules:
	 * type (string|bool|int|list), required, maxLength, pattern, enum, min, max, maxItems,
	 * itemPattern, path (local path of this instance), url (local path or https URL).
	 * Unknown fields are rejected, so nothing unexpected is ever stored.
	 *
	 * @return list<array<string, mixed>>
	 */
	private function records(Setting $s, mixed $value): array {
		if (!is_array($value) || !array_is_list($value)) {
			throw new InvalidSettingException($s->key, 'expected list');
		}
		$this->count($s, $value);
		$fields = $s->rules['records'];
		$out = [];
		foreach ($value as $i => $rec) {
			if (!is_array($rec) || ($rec !== [] && array_is_list($rec))) {
				throw new InvalidSettingException($s->key, "item $i: expected object");
			}
			if (($extra = array_diff(array_keys($rec), array_keys($fields))) !== []) {
				throw new InvalidSettingException($s->key, "item $i: unknown field " . (string)reset($extra));
			}
			$clean = [];
			foreach ($fields as $name => $f) {
				if (!array_key_exists($name, $rec) || $rec[$name] === null) {
					if ($f['required'] ?? false) {
						throw new InvalidSettingException($s->key, "item $i: $name is required");
					}
					continue;
				}
				$clean[$name] = $this->field($s->key . "[$i].$name", $f, $rec[$name]);
			}
			$out[] = $clean;
		}
		if (isset($s->rules['maxBytes']) && strlen((string)json_encode($out)) > $s->rules['maxBytes']) {
			throw new InvalidSettingException($s->key, 'too large');
		}
		if (isset($s->rules['uniqueBy'])) {
			$seen = array_column($out, $s->rules['uniqueBy']);
			if (count($seen) !== count(array_unique($seen))) {
				throw new InvalidSettingException($s->key, 'duplicate ' . $s->rules['uniqueBy']);
			}
		}
		return $out;
	}

	/** @param array<string, mixed> $f */
	private function field(string $key, array $f, mixed $v): mixed {
		switch ($f['type'] ?? 'string') {
			case 'bool':
				if (!is_bool($v)) {
					throw new InvalidSettingException($key, 'expected boolean');
				}
				return $v;
			case 'int':
				if (!is_int($v) || (isset($f['min']) && $v < $f['min']) || (isset($f['max']) && $v > $f['max'])) {
					throw new InvalidSettingException($key, 'expected integer in range');
				}
				return $v;
			case 'list':
				if (!is_array($v) || !array_is_list($v) || count($v) > ($f['maxItems'] ?? 50)) {
					throw new InvalidSettingException($key, 'expected short list');
				}
				foreach ($v as $item) {
					if (!is_string($item) || (isset($f['itemPattern']) && preg_match($f['itemPattern'], $item) !== 1) || strlen($item) > 255) {
						throw new InvalidSettingException($key, 'invalid item');
					}
				}
				return array_values(array_unique($v));
			default:
				if (!is_string($v) || !mb_check_encoding($v, 'UTF-8') || preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/', $v) === 1) {
					throw new InvalidSettingException($key, 'expected text');
				}
				if (strlen($v) > ($f['maxLength'] ?? 255) || (($f['required'] ?? false) && trim($v) === '')) {
					throw new InvalidSettingException($key, 'invalid length');
				}
				if (isset($f['pattern']) && preg_match($f['pattern'], $v) !== 1) {
					throw new InvalidSettingException($key, 'invalid format');
				}
				if (isset($f['enum']) && !in_array($v, $f['enum'], true)) {
					throw new InvalidSettingException($key, 'not allowed');
				}
				// a bundled template only (the base of an own design)
				if (($f['themeId'] ?? false) && $v !== '' && $this->themes->template($v) === null) {
					throw new InvalidSettingException($key, 'unknown template');
				}
				if (($f['css'] ?? false) && ($problem = $this->themes->cssProblem($v)) !== null) {
					throw new InvalidSettingException($key, $problem);
				}
				if (($f['path'] ?? false) && !self::isLocalPath($v)) {
					throw new InvalidSettingException($key, 'expected a path of this instance');
				}
				if (($f['url'] ?? false) && !self::isLocalPath($v) && !self::isHttpsUrl($v)) {
					throw new InvalidSettingException($key, 'expected a path of this instance or an https URL');
				}
				return $v;
		}
	}

	/** A path inside this instance: starts with one slash, no scheme, no backslash, no control characters. */
	public static function isLocalPath(string $v): bool {
		return str_starts_with($v, '/') && !str_starts_with($v, '//') && !str_contains($v, '\\')
			&& preg_match('/[\x00-\x1F\x7F\s]/', $v) !== 1 && strlen($v) <= 1024;
	}

	public static function isHttpsUrl(string $v): bool {
		$p = parse_url($v);
		return is_array($p) && ($p['scheme'] ?? '') === 'https' && ($p['host'] ?? '') !== '' && !isset($p['user']) && !isset($p['pass'])
			&& preg_match('/[\x00-\x1F\x7F\s\\\\]/', $v) !== 1 && strlen($v) <= 2048;
	}

	private function count(Setting $s, array $value): void {
		if (count($value) > ($s->rules['maxItems'] ?? 100)) {
			throw new InvalidSettingException($s->key, 'too many items');
		}
	}

	private function item(Setting $s, mixed $item): void {
		$r = $s->rules;
		if (!is_string($item) || $item === '' || !mb_check_encoding($item, 'UTF-8') || strlen($item) > ($r['itemMaxLength'] ?? 255)) {
			throw new InvalidSettingException($s->key, 'invalid item');
		}
		if (isset($r['itemPattern']) && preg_match($r['itemPattern'], $item) !== 1) {
			throw new InvalidSettingException($s->key, 'invalid item');
		}
		if (isset($r['itemEnum']) && !in_array($item, $r['itemEnum'], true)) {
			throw new InvalidSettingException($s->key, 'item not allowed');
		}
	}
}
