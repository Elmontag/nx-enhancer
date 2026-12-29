<?php

declare(strict_types=1);

namespace OCA\NxEnhancer\Tests;

use OCA\NxEnhancer\Config\InvalidSettingException;
use OCA\NxEnhancer\Config\Schema;
use OCA\NxEnhancer\Config\Scope;
use OCA\NxEnhancer\Config\SettingsService;
use OCP\Config\IUserConfig;
use OCP\IAppConfig;
use OCP\Server;

class SettingsServiceTest extends TestCase {
	private SettingsService $s;

	public function setUp(): void {
		parent::setUp();
		$this->s = Server::get(SettingsService::class);
	}

	public function testAdminAndUserValuesLiveInSeparateStores(): void {
		$u = $this->tempUser();
		$this->s->setAdmin(['line_icons' => false], ['line_icons']);
		$this->s->setUser($u->getUID(), ['line_icons' => true, 'rail_pinned' => ['files']]);
		self::assertSame(false, Server::get(IAppConfig::class)->getValueBool('nxenhancer', 'line_icons', true));
		self::assertSame(true, Server::get(IUserConfig::class)->getValueBool($u->getUID(), 'nxenhancer', 'line_icons'));
		self::assertSame(false, Server::get(IAppConfig::class)->hasKey('nxenhancer', 'rail_pinned'), 'user data never in app config');
	}

	public function testUsersCannotWriteAdministrativeKeys(): void {
		$u = $this->tempUser();
		foreach (Schema::byScope(Scope::ADMIN) as $st) {
			self::assertThrows(InvalidSettingException::class, fn () => $this->s->setUser($u->getUID(), [$st->key => $st->default]), $st->key);
		}
		self::assertThrows(InvalidSettingException::class, fn () => $this->s->setUser($u->getUID(), ['unknown' => 1]));
	}

	public function testAdminEndpointsCannotWriteUserKeysOrOtherSections(): void {
		self::assertThrows(InvalidSettingException::class, fn () => $this->s->setAdmin(['rail_pinned' => ['files']], ['rail_pinned']));
		self::assertThrows(InvalidSettingException::class, fn () => $this->s->setAdmin(['theme_template' => ''], ['feature_rail']), 'key outside the allowed list');
	}

	public function testPatchesAreAllOrNothing(): void {
		$this->s->setAdmin(['feature_rail' => true], ['feature_rail', 'rail_max_pinned']);
		self::assertThrows(InvalidSettingException::class, fn () => $this->s->setAdmin(['feature_rail' => false, 'rail_max_pinned' => 999], ['feature_rail', 'rail_max_pinned']));
		self::assertSame(true, $this->s->adminValue('feature_rail'), 'valid part must not be written');
	}

	public function testPresetsFollowTheAdminUntilTheUserChooses(): void {
		$u = $this->tempUser()->getUID();
		$this->s->setAdmin(['dashboard_hero' => false], ['dashboard_hero']);
		self::assertSame(false, $this->s->userValues($u)['dashboard_hero']);
		$this->s->setUser($u, ['dashboard_hero' => true]);
		self::assertSame(true, $this->s->userValues($u)['dashboard_hero']);
		$this->s->setUser($u, ['dashboard_hero' => null]);
		self::assertSame(false, $this->s->userValues($u)['dashboard_hero'], 'null resets to the admin default');
	}

	public function testLockedPresetsWinAndCannotBeWritten(): void {
		$u = $this->tempUser()->getUID();
		$this->s->setUser($u, ['media_continue' => false]);
		$this->s->setAdmin(['media_continue' => true, 'locked_keys' => ['media_continue']], ['media_continue', 'locked_keys']);
		self::assertSame(true, $this->s->userValues($u)['media_continue']);
		self::assertTrue(!in_array('media_continue', $this->s->userWritableKeys(), true));
		self::assertThrows(InvalidSettingException::class, fn () => $this->s->setUser($u, ['media_continue' => false]));
	}

	public function testOptOutOnlyWhenAllowed(): void {
		$u = $this->tempUser()->getUID();
		// the instance may forbid it already; the snapshot restores its own choice
		$this->s->setAdmin(['allow_optout' => true], ['allow_optout']);
		$this->s->setUser($u, ['optout' => true]);
		$this->s->setAdmin(['allow_optout' => false], ['allow_optout']);
		self::assertThrows(InvalidSettingException::class, fn () => $this->s->setUser($u, ['optout' => false]));
	}

	public function testRecentPagesOnlyWhileRemembering(): void {
		$u = $this->tempUser()->getUID();
		$page = [['path' => '/apps/files/', 'title' => 'Files', 'app' => 'files', 't' => 1, 'device' => 'desktop']];
		$this->s->setAdmin(['feature_continuity' => true, 'recent_sync' => true, 'locked_keys' => []], ['feature_continuity', 'recent_sync', 'locked_keys']);
		$this->s->setUser($u, ['recent_pages' => $page]);
		self::assertSame($page, $this->s->userValues($u)['recent_pages']);
		// switched off by the person, also within the same request
		self::assertThrows(InvalidSettingException::class, fn () => $this->s->setUser($u, ['recent_sync' => false, 'recent_pages' => $page]));
		$this->s->setUser($u, ['recent_sync' => false]);
		self::assertThrows(InvalidSettingException::class, fn () => $this->s->setUser($u, ['recent_pages' => $page]));
		$this->s->setUser($u, ['recent_sync' => true, 'recent_pages' => $page]);
		// locked off by the administration: the person's own choice no longer counts
		$this->s->setAdmin(['recent_sync' => false, 'locked_keys' => ['recent_sync']], ['recent_sync', 'locked_keys']);
		self::assertTrue(!$this->s->keepsRecent($u));
		self::assertThrows(InvalidSettingException::class, fn () => $this->s->setUser($u, ['recent_pages' => $page]));
		// the feature off for everyone
		$this->s->setAdmin(['recent_sync' => true, 'locked_keys' => [], 'feature_continuity' => false], ['recent_sync', 'locked_keys', 'feature_continuity']);
		self::assertThrows(InvalidSettingException::class, fn () => $this->s->setUser($u, ['recent_pages' => $page]));
		// clearing always works
		$this->s->setUser($u, ['recent_pages' => []]);
		self::assertSame([], $this->s->userValues($u)['recent_pages']);
	}

	public function testRememberedPagesKeepNothingTyped(): void {
		$t = static fn (string $p): string => \OCA\NxEnhancer\Controller\RecentController::trimmed($p);
		self::assertSame('/index.php/apps/files/files/12?dir=%2FFotos&openfile=true', $t('/index.php/apps/files/files/12?dir=%2FFotos&openfile=true&query=secret'));
		self::assertSame('/index.php/apps/mail/compose', $t('/index.php/apps/mail/compose?to=a%40b.example&subject=x&body=y'));
		self::assertSame('/index.php/apps/music/#/album/3', $t('/index.php/apps/music/#/album/3?q=x'));
		self::assertSame('/index.php/apps/calendar/timeGridWeek/now', $t('/index.php/apps/calendar/timeGridWeek/now'));
	}

	public function testResetRemovesOnlyOwnValues(): void {
		$a = $this->tempUser('a')->getUID();
		$b = $this->tempUser('b')->getUID();
		$this->s->setUser($a, ['rail_pinned' => ['files']]);
		$this->s->setUser($b, ['rail_pinned' => ['mail']]);
		$this->s->resetUser($a);
		self::assertSame([], $this->s->userValues($a)['rail_pinned']);
		self::assertSame(['mail'], $this->s->userValues($b)['rail_pinned']);
	}
}
