<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Tests;

use OCA\NxEnhancer\Config\Schema;
use OCA\NxEnhancer\Config\Scope;
use OCA\NxEnhancer\Config\Setting;
use OCP\Config\ValueType;
use OCP\IAppConfig;
use OCP\IUser;
use OCP\IUserManager;
use OCP\Server;

class AssertionFailed extends \RuntimeException {
}

abstract class TestCase {
	/** @var array<string, mixed> */
	private array $snapshot = [];
	/** @var list<IUser> */
	private array $users = [];
	/** @var list<callable> run after each test (groups and the like) */
	protected array $cleanup = [];

	public function setUp(): void {
		$config = Server::get(IAppConfig::class);
		foreach (Schema::byScope(Scope::ADMIN, Scope::PRESET) as $st) {
			if ($config->hasKey('nxenhancer', $st->key, $st->lazy)) {
				$this->snapshot[$st->key] = $this->read($st);
			}
		}
	}

	public function tearDown(): void {
		$config = Server::get(IAppConfig::class);
		foreach (Schema::byScope(Scope::ADMIN, Scope::PRESET) as $st) {
			$config->deleteKey('nxenhancer', $st->key);
			if (array_key_exists($st->key, $this->snapshot)) {
				$v = $this->snapshot[$st->key];
				match ($st->type) {
					ValueType::BOOL => $config->setValueBool('nxenhancer', $st->key, (bool)$v, $st->lazy),
					ValueType::INT => $config->setValueInt('nxenhancer', $st->key, (int)$v, $st->lazy),
					ValueType::ARRAY => $config->setValueArray('nxenhancer', $st->key, (array)$v, $st->lazy),
					default => $config->setValueString('nxenhancer', $st->key, (string)$v, $st->lazy),
				};
			}
		}
		foreach ($this->users as $u) {
			$u->delete();
		}
		foreach ($this->cleanup as $fn) {
			$fn();
		}
		$this->cleanup = [];
		$config->clearCache();
	}

	private function read(Setting $st): mixed {
		$config = Server::get(IAppConfig::class);
		return match ($st->type) {
			ValueType::BOOL => $config->getValueBool('nxenhancer', $st->key, false, $st->lazy),
			ValueType::INT => $config->getValueInt('nxenhancer', $st->key, 0, $st->lazy),
			ValueType::ARRAY => $config->getValueArray('nxenhancer', $st->key, [], $st->lazy),
			default => $config->getValueString('nxenhancer', $st->key, '', $st->lazy),
		};
	}

	protected function tempUser(string $suffix = ''): IUser {
		$uid = 'nxe-test-' . bin2hex(random_bytes(4)) . $suffix;
		$user = Server::get(IUserManager::class)->createUser($uid, bin2hex(random_bytes(16)) . 'Aa1!');
		if (!$user instanceof IUser) {
			throw new \RuntimeException('could not create test user');
		}
		$this->users[] = $user;
		return $user;
	}

	protected static function assertSame(mixed $expected, mixed $actual, string $msg = ''): void {
		if ($expected !== $actual) {
			throw new AssertionFailed(($msg ? "$msg: " : '') . 'expected ' . var_export($expected, true) . ', got ' . var_export($actual, true));
		}
	}

	protected static function assertTrue(bool $v, string $msg = 'expected true'): void {
		if (!$v) {
			throw new AssertionFailed($msg);
		}
	}

	/** @param class-string<\Throwable> $class */
	protected static function assertThrows(string $class, callable $fn, string $msg = ''): void {
		try {
			$fn();
		} catch (\Throwable $e) {
			if ($e instanceof $class) {
				return;
			}
			throw new AssertionFailed(($msg ? "$msg: " : '') . 'expected ' . $class . ', got ' . get_class($e) . ': ' . $e->getMessage());
		}
		throw new AssertionFailed(($msg ? "$msg: " : '') . 'expected ' . $class . ', nothing thrown');
	}
}
