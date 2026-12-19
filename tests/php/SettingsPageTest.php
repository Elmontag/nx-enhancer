<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Tests;

use OCA\NxEnhancer\Settings\AdminSection;
use OCA\NxEnhancer\Settings\DesignSettings;
use OCA\NxEnhancer\Settings\FormAccess;
use OCA\Settings\Service\AuthorizedGroupService;
use OCP\IGroupManager;
use OCP\IUser;
use OCP\IUserSession;
use OCP\Server;

/** The administration page: one page for both forms, the design delegable on its own. */
class SettingsPageTest extends TestCase {
	private ?IUser $before = null;
	private ?string $group = null;
	/** @var list<int> */
	private array $delegations = [];

	public function setUp(): void {
		parent::setUp();
		$this->before = Server::get(IUserSession::class)->getUser();
	}

	public function tearDown(): void {
		foreach ($this->delegations as $id) {
			Server::get(AuthorizedGroupService::class)->delete($id);
		}
		if ($this->group !== null) {
			Server::get(IGroupManager::class)->get($this->group)?->delete();
		}
		Server::get(IUserSession::class)->setUser($this->before);
		parent::tearDown();
	}

	private function as(IUser $user): void {
		Server::get(IUserSession::class)->setUser($user);
	}

	public function testTheSectionCarriesTheNameOfTheApp(): void {
		self::assertSame('NX Enhancer', Server::get(AdminSection::class)->getName());
	}

	public function testNormalAccountsGetNeitherForm(): void {
		$this->as($this->tempUser('plain'));
		self::assertSame(['interface' => false, 'design' => false], Server::get(FormAccess::class)->forms());
	}

	public function testAdministratorsGetBothAndTheDesignOnlyOnce(): void {
		$user = $this->tempUser('adm');
		Server::get(IGroupManager::class)->get('admin')?->addUser($user);
		$this->as($user);
		self::assertSame(['interface' => true, 'design' => true], Server::get(FormAccess::class)->forms());
		// the design is part of the page of the other form; its own stays empty
		self::assertSame('empty', Server::get(DesignSettings::class)->getForm()->getTemplateName());
	}

	public function testDesignCanBeDelegatedWithoutTheRest(): void {
		$user = $this->tempUser('design');
		$this->group = 'nxe-test-design-' . bin2hex(random_bytes(3));
		Server::get(IGroupManager::class)->createGroup($this->group)?->addUser($user);
		$this->delegations[] = Server::get(AuthorizedGroupService::class)->create($this->group, DesignSettings::class)->getId();
		$this->as($user);
		self::assertSame(['interface' => false, 'design' => true], Server::get(FormAccess::class)->forms());
		self::assertSame('settings', Server::get(DesignSettings::class)->getForm()->getTemplateName());
	}
}
