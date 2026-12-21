<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Config;

use OCA\NxEnhancer\AppInfo\Application;
use OCP\Config\IUserConfig;
use OCP\Config\ValueType;
use OCP\IAppConfig;

/**
 * Reads and writes settings, strictly separated by scope:
 *  - administrative values live in app config (IAppConfig),
 *  - personal values live in the user's own config (IUserConfig).
 * Presets combine both: the administrator's value is the default, the user's
 * value wins unless the administrator locked the key.
 */
class SettingsService {
	public function __construct(
		private IAppConfig $appConfig,
		private IUserConfig $userConfig,
		private Validator $validator,
	) {
	}

	/** @return array<string, mixed> administrative values (ADMIN and PRESET defaults); $lazy false skips large values read on demand */
	public function adminValues(bool $lazy = true): array {
		$out = [];
		foreach (Schema::byScope(Scope::ADMIN, Scope::PRESET) as $s) {
			if (!$lazy && $s->lazy) {
				continue;
			}
			$out[$s->key] = $this->readApp($s);
		}
		return $out;
	}

	public function adminValue(string $key): mixed {
		$s = Schema::get($key);
		if ($s === null || !$s->scope->inAppConfig()) {
			throw new InvalidSettingException($key, 'unknown setting');
		}
		return $this->readApp($s);
	}

	/**
	 * @param array<string, mixed> $patch
	 * @param list<string> $allowedKeys keys the caller may write
	 * @return array<string, mixed> the stored, normalized values
	 */
	public function setAdmin(array $patch, array $allowedKeys): array {
		$clean = [];
		foreach ($patch as $key => $value) {
			$s = Schema::get((string)$key);
			if ($s === null || !$s->scope->inAppConfig() || !in_array($s->key, $allowedKeys, true)) {
				throw new InvalidSettingException((string)$key, 'not writable here');
			}
			$clean[$s->key] = $this->validator->validate($s, $value);
		}
		// validate everything first, then write: a bad value never leaves a half-applied patch
		foreach ($clean as $key => $value) {
			$this->writeApp(Schema::get($key), $value);
		}
		return $clean;
	}

	/** @return list<string> */
	public function lockedKeys(): array {
		return array_values(array_intersect((array)$this->adminValue('locked_keys'), Schema::presetKeys()));
	}

	/** @return array<string, mixed> the user's own values plus effective presets */
	public function userValues(string $uid, bool $lazy = true): array {
		$locked = $this->lockedKeys();
		$out = [];
		foreach (Schema::byScope(Scope::USER, Scope::PRESET) as $s) {
			if (!$lazy && $s->lazy) {
				continue;
			}
			if ($s->scope === Scope::PRESET && (in_array($s->key, $locked, true) || !$this->userConfig->hasKey($uid, Application::APP_ID, $s->key))) {
				$out[$s->key] = $this->readApp($s);
				continue;
			}
			$out[$s->key] = $this->readUser($uid, $s);
		}
		return $out;
	}

	/**
	 * Where the effective presets come from, for the personal settings page.
	 *
	 * @return array{defaults: array<string, mixed>, own: list<string>} the administrator's values and the keys the person chose themselves
	 */
	public function presetSources(string $uid): array {
		$locked = $this->lockedKeys();
		$defaults = [];
		$own = [];
		foreach (Schema::byScope(Scope::PRESET) as $s) {
			$defaults[$s->key] = $this->readApp($s);
			if (!in_array($s->key, $locked, true) && $this->userConfig->hasKey($uid, Application::APP_ID, $s->key)) {
				$own[] = $s->key;
			}
		}
		return ['defaults' => $defaults, 'own' => $own];
	}

	/** @return list<string> keys the user may write for themselves */
	public function userWritableKeys(): array {
		$locked = $this->lockedKeys();
		$keys = [];
		foreach (Schema::byScope(Scope::USER, Scope::PRESET) as $s) {
			if ($s->scope === Scope::PRESET && in_array($s->key, $locked, true)) {
				continue;
			}
			if ($s->key === 'optout' && !$this->adminValue('allow_optout')) {
				continue;
			}
			$keys[] = $s->key;
		}
		return $keys;
	}

	/**
	 * @param array<string, mixed> $patch values; null resets a preset to the administrator's default
	 * @return array<string, mixed>
	 */
	public function setUser(string $uid, array $patch): array {
		$writable = $this->userWritableKeys();
		$clean = [];
		foreach ($patch as $key => $value) {
			$s = Schema::get((string)$key);
			if ($s === null || !in_array($s->key, $writable, true)) {
				throw new InvalidSettingException((string)$key, 'not writable');
			}
			$clean[$s->key] = $value === null ? null : $this->validator->validate($s, $value);
		}
		// recent pages are only kept while remembering is on, for the instance and for the person;
		// clearing them is always allowed
		if (($clean['recent_pages'] ?? []) !== [] && !$this->keepsRecent($uid, $clean)) {
			throw new InvalidSettingException('recent_pages', 'not writable');
		}
		foreach ($clean as $key => $value) {
			if ($value === null) {
				$this->userConfig->deleteUserConfig($uid, Application::APP_ID, $key);
				continue;
			}
			$this->writeUser($uid, Schema::get($key), $value);
		}
		return $this->userValues($uid);
	}

	/**
	 * Whether recently opened pages may be kept for this person.
	 *
	 * @param array<string, mixed> $patch values written in the same request, which count already
	 */
	public function keepsRecent(string $uid, array $patch = []): bool {
		if (!$this->adminValue('feature_continuity')) {
			return false;
		}
		if (!array_key_exists('recent_sync', $patch)) {
			return $this->userValues($uid)['recent_sync'] === true;
		}
		// null resets the person's choice to the administrator's default
		return ($patch['recent_sync'] ?? $this->readApp(Schema::get('recent_sync'))) === true;
	}

	public function resetUser(string $uid): void {
		foreach (Schema::byScope(Scope::USER, Scope::PRESET) as $s) {
			$this->userConfig->deleteUserConfig($uid, Application::APP_ID, $s->key);
		}
	}

	private function readApp(Setting $s): mixed {
		$app = Application::APP_ID;
		return match ($s->type) {
			ValueType::BOOL => $this->appConfig->getValueBool($app, $s->key, (bool)$s->default, $s->lazy),
			ValueType::INT => $this->appConfig->getValueInt($app, $s->key, (int)$s->default, $s->lazy),
			ValueType::ARRAY => $this->appConfig->getValueArray($app, $s->key, (array)$s->default, $s->lazy),
			default => $this->appConfig->getValueString($app, $s->key, (string)$s->default, $s->lazy),
		};
	}

	private function writeApp(Setting $s, mixed $v): void {
		$app = Application::APP_ID;
		match ($s->type) {
			ValueType::BOOL => $this->appConfig->setValueBool($app, $s->key, $v, $s->lazy),
			ValueType::INT => $this->appConfig->setValueInt($app, $s->key, $v, $s->lazy),
			ValueType::ARRAY => $this->appConfig->setValueArray($app, $s->key, $v, $s->lazy),
			default => $this->appConfig->setValueString($app, $s->key, $v, $s->lazy),
		};
	}

	private function readUser(string $uid, Setting $s): mixed {
		$app = Application::APP_ID;
		return match ($s->type) {
			ValueType::BOOL => $this->userConfig->getValueBool($uid, $app, $s->key, (bool)$s->default, $s->lazy),
			ValueType::INT => $this->userConfig->getValueInt($uid, $app, $s->key, (int)$s->default, $s->lazy),
			ValueType::ARRAY => $this->userConfig->getValueArray($uid, $app, $s->key, (array)$s->default, $s->lazy),
			default => $this->userConfig->getValueString($uid, $app, $s->key, (string)$s->default, $s->lazy),
		};
	}

	private function writeUser(string $uid, Setting $s, mixed $v): void {
		$app = Application::APP_ID;
		match ($s->type) {
			ValueType::BOOL => $this->userConfig->setValueBool($uid, $app, $s->key, $v, $s->lazy),
			ValueType::INT => $this->userConfig->setValueInt($uid, $app, $s->key, $v, $s->lazy),
			ValueType::ARRAY => $this->userConfig->setValueArray($uid, $app, $s->key, $v, $s->lazy),
			default => $this->userConfig->setValueString($uid, $app, $s->key, $v, $s->lazy),
		};
	}
}
