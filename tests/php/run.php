<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * Minimal test runner without dependencies. Runs inside a Nextcloud container
 * against the real server:
 *   docker compose -f dev/docker-compose.yml exec -u www-data nc35 \
 *     php custom_apps/nxenhancer/tests/php/run.php
 * Every test restores what it changes (app config snapshot, temporary user).
 */

require_once '/var/www/html/lib/base.php';
require_once __DIR__ . '/TestCase.php';

\OC_App::loadApp('nxenhancer');

$filter = $argv[1] ?? '';
$failed = 0;
$passed = 0;
foreach (glob(__DIR__ . '/*Test.php') ?: [] as $file) {
	require_once $file;
	$class = 'OCA\\NxEnhancer\\Tests\\' . basename($file, '.php');
	foreach (get_class_methods($class) as $method) {
		if (!str_starts_with($method, 'test') || ($filter !== '' && !str_contains($class . '::' . $method, $filter))) {
			continue;
		}
		/** @var \OCA\NxEnhancer\Tests\TestCase $t */
		$t = new $class();
		try {
			$t->setUp();
			$t->$method();
			$passed++;
			echo "✓ " . basename($file, '.php') . "::$method\n";
		} catch (\Throwable $e) {
			$failed++;
			echo "✗ " . basename($file, '.php') . "::$method\n    " . get_class($e) . ': ' . $e->getMessage() . "\n    at " . $e->getFile() . ':' . $e->getLine() . "\n";
		} finally {
			try {
				$t->tearDown();
			} catch (\Throwable $e) {
				$failed++;
				echo "✗ tearDown of $method: " . $e->getMessage() . "\n";
			}
		}
	}
}
echo "\n$passed passed, $failed failed\n";
exit($failed > 0 ? 1 : 0);
