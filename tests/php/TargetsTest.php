<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Tests;

use OCA\NxEnhancer\Controller\UserConfigController;
use OCP\Config\IUserConfig;
use OCP\IUserManager;
use OCP\IUserSession;
use OCP\Server;

class TargetsTest extends TestCase {
	public function testNewEntriesFollowTheChoicesInCalendarAndTasks(): void {
		$uid = 'nxe-targets-' . bin2hex(random_bytes(4));
		$user = Server::get(IUserManager::class)->createUser($uid, bin2hex(random_bytes(16)));
		$session = Server::get(IUserSession::class);
		$before = $session->getUser();
		$c = Server::get(IUserConfig::class);
		try {
			$session->setUser($user);
			$ask = static fn () => Server::get(UserConfigController::class)->targets()->getData();
			self::assertSame(['timezone' => '', 'taskList' => ''], $ask());
			$c->setValueString($uid, 'calendar', 'timezone', 'automatic');
			self::assertSame('', $ask()['timezone'], 'automatic means the zone of the device');
			$c->setValueString($uid, 'calendar', 'timezone', 'America/New_York');
			$c->setValueString($uid, 'tasks', 'various_defaultCalendarId', 'privat');
			self::assertSame(['timezone' => 'America/New_York', 'taskList' => 'privat'], $ask());
		} finally {
			$session->setUser($before);
			$user->delete();
		}
	}
}
