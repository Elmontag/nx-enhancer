<?php

declare(strict_types=1);

namespace OCA\NxEnhancer\Tests;

use OCA\NxEnhancer\AppInfo\Application;
use OCA\NxEnhancer\Config\SettingsService;
use OCA\NxEnhancer\Migration\RenameThemeTemplates;
use OCA\NxEnhancer\Service\AccessService;
use OCA\NxEnhancer\Service\NavigationService;
use OCA\NxEnhancer\Service\ThemeService;
use OCP\App\IAppManager;
use OCP\IAppConfig;
use OCP\IGroupManager;
use OCP\IURLGenerator;
use OCP\L10N\IFactory;
use OCP\Server;

class ServicesTest extends TestCase {
	public function testLocalPathAcceptsOnlyThisInstance(): void {
		$nav = Server::get(NavigationService::class);
		$m = new \ReflectionMethod($nav, 'localPath');
		$origin = rtrim(Server::get(IURLGenerator::class)->getAbsoluteURL('/'), '/');
		self::assertSame('/index.php/apps/files/', $m->invoke($nav, $origin . '/index.php/apps/files/'));
		self::assertSame('/apps/x/img/a.svg', $m->invoke($nav, '/apps/x/img/a.svg'));
		foreach (['https://evil.example/', '//evil.example/x', 'javascript:alert(1)', '/a\\b', "/a\nb", '', 'apps/files', $origin . '.evil.example/x'] as $bad) {
			self::assertSame(null, $m->invoke($nav, $bad), var_export($bad, true));
		}
	}

	public function testNavigationEntriesAreSanitized(): void {
		foreach (Server::get(NavigationService::class)->apps() as $a) {
			self::assertTrue(preg_match('/^[a-z0-9_.-]{1,64}$/', $a['id']) === 1, $a['id']);
			self::assertTrue(str_starts_with($a['href'], '/') && !str_starts_with($a['href'], '//'), $a['href']);
		}
	}

	public function testThemeTemplatesAreSafeAndVersioned(): void {
		$themes = Server::get(ThemeService::class);
		$ids = array_column($themes->templates(), 'id');
		self::assertTrue(count($ids) >= 5, 'bundled templates');
		foreach ($ids as $id) {
			self::assertTrue(preg_match('/^[a-z0-9-]{1,64}$/', $id) === 1);
			$css = $themes->templateCss($id);
			self::assertTrue($css !== '' && stripos($css, '@import') === false && preg_match('#url\(\s*["\']?(https?:)?//#i', $css) !== 1, "template $id stays local");
			self::assertTrue(preg_match('~/\* @(root|light|dark) \*/~', $css) === 0 && !str_contains($css, '@font-face'), "template $id fills the frame, fonts are linked");
			self::assertSame(1, substr_count($css, '--color-main-background-rgb: ' . $this->background($css)), "template $id: day colors once");
			$look = $themes->look($id);
			foreach (['light', 'dark'] as $mode) {
				self::assertSame(['primary', 'background', 'rail', 'card', 'scene'], array_keys(array_filter($look[$mode])), "template $id, $mode: a complete picture");
				self::assertTrue(preg_match('/^url\("data:image\/svg\+xml,[^"]+"\)$/', $look[$mode]['scene']) === 1, "template $id, $mode: scene");
			}
			self::assertTrue($look['light']['card'] !== $look['dark']['card'], "template $id: day and night differ");
		}
		self::assertSame(null, $themes->template('../manifest'));
		Server::get(SettingsService::class)->setAdmin(['theme_template' => ''], ['theme_template']);
		$v1 = $themes->version();
		Server::get(SettingsService::class)->setAdmin(['theme_template' => $ids[0]], ['theme_template']);
		self::assertTrue($v1 !== $themes->version(), 'version changes with the theme');
		self::assertTrue($themes->hasTheme());
	}

	private function background(string $css): string {
		preg_match('/--color-main-background-rgb: ([\d, ]+);/', $css, $m);
		return $m[1] . ';';
	}

	public function testFontsAreLinkedForWhoeverUsesThem(): void {
		$themes = Server::get(ThemeService::class);
		$settings = Server::get(SettingsService::class);
		$settings->setAdmin(['theme_template' => 'wolkenblau', 'theme_custom_css' => ''], ['theme_template', 'theme_custom_css']);
		self::assertSame([], $themes->fonts(), 'system font only');
		self::assertTrue(!str_contains($themes->css(), '@font-face'));
		$settings->setAdmin(['theme_custom_css' => "h1 { font-family: 'Cinzel'; }"], ['theme_custom_css']);
		self::assertSame(['Cinzel'], array_column($themes->fonts(), 'family'), 'own CSS uses a font of the app by name');
		$settings->setAdmin(['theme_template' => 'schmiede', 'theme_custom_css' => ''], ['theme_template', 'theme_custom_css']);
		self::assertSame(['Instrument Sans', 'Cinzel'], array_column($themes->fonts(), 'family'));
		$settings->setAdmin(['theme_custom_css' => '@font-face { font-family: "Cinzel"; src: url(data:font/woff2;base64,AAAA) }'], ['theme_custom_css']);
		self::assertSame(['Instrument Sans'], array_column($themes->fonts(), 'family'), 'a font the own CSS brings itself is not replaced');
		$settings->setAdmin(['theme_custom_css' => ''], ['theme_custom_css']);
		foreach ($themes->fonts() as $f) {
			self::assertTrue(str_contains($themes->css(), 'url("' . $f['url'] . '")'), 'same address in stylesheet and preload');
			$file = dirname(__DIR__, 2) . '/themes/fonts/' . basename((string)parse_url($f['url'], PHP_URL_PATH));
			self::assertSame('wOF2', substr((string)file_get_contents($file), 0, 4));
		}
	}

	public function testRenamedTemplatesStayChosenAndDescriptionsAreTranslated(): void {
		$config = Server::get(IAppConfig::class);
		foreach (RenameThemeTemplates::RENAMED as $old => $new) {
			self::assertSame(null, Server::get(ThemeService::class)->template($old), "$old is gone");
			self::assertTrue(Server::get(ThemeService::class)->template($new) !== null, "$new is shipped");
			$config->setValueString(Application::APP_ID, 'theme_template', $old);
			Server::get(RenameThemeTemplates::class)->run(new \OC\Migration\NullOutput());
			self::assertSame($new, $config->getValueString(Application::APP_ID, 'theme_template', ''));
			// once done, it leaves the choice alone
			Server::get(RenameThemeTemplates::class)->run(new \OC\Migration\NullOutput());
			self::assertSame($new, $config->getValueString(Application::APP_ID, 'theme_template', ''));
		}
		$de = new ThemeService(Server::get(IAppManager::class), $config, Server::get(IFactory::class)->get(Application::APP_ID, 'de'));
		self::assertSame('Altgold und Pergament unter einem Sternenhimmel', $de->template('sternwarte')['description'] ?? null);
		foreach ($de->templates() as $t) {
			self::assertTrue($t['description'] !== Server::get(ThemeService::class)->template($t['id'])['description'] || $t['description'] === '', $t['id'] . ' has a German description');
		}
	}

	public function testAccessFollowsGroupsAndOptOut(): void {
		$s = Server::get(SettingsService::class);
		$access = Server::get(AccessService::class);
		$u = $this->tempUser();
		self::assertTrue($access->isEnabledFor($u), 'everyone by default');
		$groups = Server::get(IGroupManager::class);
		$gid = 'nxe-test-group-' . bin2hex(random_bytes(3));
		$g = $groups->createGroup($gid);
		try {
			// the instance may forbid opting out already; the snapshot restores its own choice
			$s->setAdmin(['enabled_groups' => [$gid], 'allow_optout' => true], ['enabled_groups', 'allow_optout']);
			self::assertTrue(!$access->isEnabledFor($u), 'not in group');
			$g->addUser($u);
			self::assertTrue($access->isEnabledFor($u), 'in group');
			$s->setUser($u->getUID(), ['optout' => true]);
			self::assertTrue(!$access->isEnabledFor($u), 'opted out');
			$s->setAdmin(['allow_optout' => false], ['allow_optout']);
			self::assertTrue($access->isEnabledFor($u), 'opt-out ignored when not allowed');
			self::assertTrue(!$access->isAdmin($u));
		} finally {
			$g->delete();
		}
	}
}
