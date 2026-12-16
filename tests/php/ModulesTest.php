<?php

declare(strict_types=1);

namespace OCA\NxEnhancer\Tests;

use OCA\NxEnhancer\Config\InvalidSettingException;
use OCA\NxEnhancer\Config\SettingsService;
use OCA\NxEnhancer\Service\AudienceService;
use OCA\NxEnhancer\Service\ShellStateService;
use OCP\IGroupManager;
use OCP\Server;

/** Announcements, shortcuts, group defaults, display and history. */
class ModulesTest extends TestCase {
	private function group(): \OCP\IGroup {
		$gid = 'nxe-test-group-' . bin2hex(random_bytes(3));
		$g = Server::get(IGroupManager::class)->createGroup($gid);
		$this->cleanup[] = static fn () => $g->delete();
		return $g;
	}

	public function testAnnouncementsReachOnlyTheirAudienceAndTime(): void {
		$s = Server::get(SettingsService::class);
		$g = $this->group();
		$in = $this->tempUser('in');
		$out = $this->tempUser('out');
		$g->addUser($in);
		$now = time();
		$s->setAdmin(['announcements' => [
			['id' => 'allofus1', 'title' => 'For all', 'level' => 'info'],
			['id' => 'groupmsg', 'title' => 'For the group', 'level' => 'warning', 'groups' => [$g->getGID()]],
			['id' => 'pastmsg1', 'title' => 'Over', 'level' => 'info', 'end' => $now - 10],
			['id' => 'futuremsg', 'title' => 'Later', 'level' => 'info', 'start' => $now + 3600],
			['id' => 'critical1', 'title' => 'Stays', 'level' => 'critical', 'dismissible' => true],
		]], ['announcements']);
		$a = Server::get(AudienceService::class);
		self::assertSame(['allofus1', 'groupmsg', 'critical1'], array_column($a->announcements($in), 'id'));
		self::assertSame(['allofus1', 'critical1'], array_column($a->announcements($out), 'id'));
		$crit = array_values(array_filter($a->announcements($in), static fn ($x) => $x['id'] === 'critical1'))[0];
		self::assertSame(false, $crit['dismissible'], 'critical cannot be dismissed');

		// dismissed ones disappear for that person only; critical ones stay
		$s->setUser($in->getUID(), ['dismissed_announcements' => ['allofus1', 'critical1', 'goneid12']]);
		$st = Server::get(ShellStateService::class)->build($in);
		self::assertSame(['groupmsg', 'critical1'], array_column($st['announcements'], 'id'));
		self::assertSame(['allofus1', 'critical1'], $st['dismissedAnnouncements'], 'unknown ids are pruned');
		self::assertSame(['allofus1', 'critical1'], array_column(Server::get(ShellStateService::class)->build($out)['announcements'], 'id'));
	}

	public function testAnnouncementRecordsAreValidated(): void {
		$s = Server::get(SettingsService::class);
		$bad = [
			[['id' => 'x', 'title' => 'short id', 'level' => 'info']],
			[['id' => 'abcdefgh', 'title' => '', 'level' => 'info']],
			[['id' => 'abcdefgh', 'title' => 'a', 'level' => 'urgent']],
			[['id' => 'abcdefgh', 'title' => 'a', 'level' => 'info', 'link' => 'javascript:alert(1)']],
			[['id' => 'abcdefgh', 'title' => 'a', 'level' => 'info', 'link' => 'http://plain.example/']],
			[['id' => 'abcdefgh', 'title' => 'a', 'level' => 'info', 'link' => '//evil.example/']],
			[['id' => 'abcdefgh', 'title' => 'a', 'level' => 'info', 'html' => '<b>x</b>']],
			[['id' => 'abcdefgh', 'title' => 'a', 'level' => 'info', 'start' => 'tomorrow']],
			[['id' => 'abcdefgh', 'title' => 'a', 'level' => 'info'], ['id' => 'abcdefgh', 'title' => 'b', 'level' => 'info']],
			[['id' => 'abcdefgh', 'title' => "a\x01", 'level' => 'info']],
		];
		foreach ($bad as $i => $v) {
			self::assertThrows(InvalidSettingException::class, fn () => $s->setAdmin(['announcements' => $v], ['announcements']), "case $i");
		}
		$ok = $s->setAdmin(['announcements' => [['id' => 'abcdefgh', 'title' => 'Wartung', 'level' => 'info', 'link' => 'https://status.example/x']]], ['announcements']);
		self::assertSame('https://status.example/x', $ok['announcements'][0]['link']);
	}

	public function testUsersCannotWriteAdministrativeLists(): void {
		$s = Server::get(SettingsService::class);
		$u = $this->tempUser();
		foreach (['announcements', 'shared_shortcuts', 'group_rail_defaults'] as $key) {
			self::assertThrows(InvalidSettingException::class, fn () => $s->setUser($u->getUID(), [$key => []]), $key);
		}
	}

	public function testOwnShortcutsStayInsideTheInstance(): void {
		$s = Server::get(SettingsService::class);
		$u = $this->tempUser()->getUID();
		foreach (['https://evil.example/', '//evil.example/', 'javascript:alert(1)', 'apps/files', "/a\nb"] as $url) {
			self::assertThrows(InvalidSettingException::class, fn () => $s->setUser($u, ['shortcuts' => [['id' => 'abcdefgh', 'title' => 'x', 'url' => $url]]]), $url);
		}
		self::assertThrows(InvalidSettingException::class, fn () => $s->setUser($u, ['shortcuts' => [['id' => 'abcdefgh', 'title' => 'x', 'url' => '/apps/files/', 'icon' => 'skull']]]));
		$v = $s->setUser($u, ['shortcuts' => [['id' => 'abcdefgh', 'title' => 'Fotos', 'url' => '/apps/photos/', 'icon' => 'image']]]);
		self::assertSame('/apps/photos/', $v['shortcuts'][0]['url']);
	}

	public function testSharedShortcutsAndGroupDefaultsFollowGroups(): void {
		$s = Server::get(SettingsService::class);
		$fam = $this->group();
		$office = $this->group();
		$u = $this->tempUser();
		$other = $this->tempUser('o');
		$fam->addUser($u);
		$office->addUser($u);
		$s->setAdmin([
			'shared_shortcuts' => [
				['id' => 'album001', 'title' => 'Album', 'url' => '/apps/photos/albums', 'icon' => 'image', 'groups' => [$fam->getGID()]],
				['id' => 'intra001', 'title' => 'Intranet', 'url' => 'https://intranet.example/', 'icon' => 'briefcase'],
			],
			'group_rail_defaults' => [
				['group' => $office->getGID(), 'apps' => ['files', 'spreed']],
				['group' => $fam->getGID(), 'apps' => ['photos', 'calendar']],
			],
			'rail_default_pinned' => ['files'],
		], ['shared_shortcuts', 'group_rail_defaults', 'rail_default_pinned']);
		$a = Server::get(AudienceService::class);
		self::assertSame(['shared-album001', 'shared-intra001'], array_column($a->sharedShortcuts($u), 'id'));
		self::assertSame(['shared-intra001'], array_column($a->sharedShortcuts($other), 'id'));
		self::assertSame(['files', 'spreed'], $a->railDefault($u), 'first matching group wins');
		self::assertSame(['files'], $a->railDefault($other));
		self::assertThrows(InvalidSettingException::class, fn () => $s->setAdmin(['group_rail_defaults' => [['group' => 'a', 'apps' => []], ['group' => 'a', 'apps' => []]]], ['group_rail_defaults']));
		self::assertThrows(InvalidSettingException::class, fn () => $s->setAdmin(['shared_shortcuts' => [['id' => 'abcdefgh', 'title' => 'x', 'url' => 'data:text/html,x']]], ['shared_shortcuts']));
	}

	public function testDisplayFlagsAndModuleSwitches(): void {
		$s = Server::get(SettingsService::class);
		$u = $this->tempUser();
		$st = Server::get(ShellStateService::class);
		self::assertSame(false, $st->build($u)['features']['large']);
		$s->setUser($u->getUID(), ['ui_density' => 'large', 'rail_names' => 'always']);
		$f = $st->build($u)['features'];
		self::assertTrue($f['large'] && $f['labels']);
		self::assertThrows(InvalidSettingException::class, fn () => $s->setUser($u->getUID(), ['ui_density' => 'huge']));
		$s->setAdmin(['feature_shortcuts' => false], ['feature_shortcuts']);
		$s->setUser($u->getUID(), ['shortcuts' => [['id' => 'abcdefgh', 'title' => 'x', 'url' => '/apps/files/']]]);
		$b = $st->build($u);
		self::assertSame([], $b['shortcuts']['own'], 'a switched-off module sends nothing');
		self::assertSame(false, $b['shortcuts']['inRail']);
		self::assertTrue(!array_key_exists('recent_pages', $b) && !array_key_exists('theme_custom_css', $b));
	}

	public function testRecentPagesAreBoundedAndOptional(): void {
		$s = Server::get(SettingsService::class);
		$u = $this->tempUser()->getUID();
		$list = [];
		for ($i = 0; $i < 21; $i++) {
			$list[] = ['path' => "/apps/files/?dir=/$i", 'title' => "D$i", 'app' => 'files', 't' => 1, 'device' => 'phone'];
		}
		self::assertThrows(InvalidSettingException::class, fn () => $s->setUser($u, ['recent_pages' => $list]), 'max 20');
		self::assertThrows(InvalidSettingException::class, fn () => $s->setUser($u, ['recent_pages' => [['path' => 'https://evil.example/', 'title' => 'x']]]));
		self::assertThrows(InvalidSettingException::class, fn () => $s->setUser($u, ['recent_pages' => [['path' => '/apps/x', 'title' => 'x', 'device' => 'fridge']]]));
		$s->setUser($u, ['recent_pages' => array_slice($list, 0, 20)]);
		self::assertSame(20, count($s->userValues($u)['recent_pages']));
		self::assertTrue(!array_key_exists('recent_pages', $s->userValues($u, false)), 'not read on every page');
	}
}
