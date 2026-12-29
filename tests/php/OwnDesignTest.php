<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Tests;

use OCA\NxEnhancer\AppInfo\Application;
use OCA\NxEnhancer\Config\InvalidSettingException;
use OCA\NxEnhancer\Config\Schema;
use OCA\NxEnhancer\Config\Validator;
use OCA\NxEnhancer\Migration\MoveCustomCssToOwnDesign;
use OCA\NxEnhancer\Service\AboutService;
use OCA\NxEnhancer\Service\ThemeService;
use OCP\IAppConfig;
use OCP\Server;

class OwnDesignTest extends TestCase {
	private const ID = 'own-test0000001';

	private function v(string $key, mixed $value): mixed {
		return Server::get(Validator::class)->validate(Schema::get($key), $value);
	}

	private function design(array $extra = []): array {
		return ['id' => self::ID, 'name' => 'Test', 'base' => 'schmiede', 'css' => ':root { --own-test: 1; }', ...$extra];
	}

	private function store(array $designs, string $template, string $supplement = ''): void {
		$c = Server::get(IAppConfig::class);
		$c->setValueArray(Application::APP_ID, 'theme_own', $designs, true);
		$c->setValueString(Application::APP_ID, 'theme_template', $template);
		$c->setValueString(Application::APP_ID, 'theme_custom_css', $supplement, true);
		$c->clearCache();
	}

	public function testOwnDesignGetsTheRulesItNames(): void {
		$themes = Server::get(ThemeService::class);
		$this->store([$this->design(['css' => ":root { --nxs-gap: 0px; }\n/* nxe-rules: base */"])], self::ID);
		self::assertTrue(str_contains($themes->css(), '.nxe-rail__item' . \OCA\NxEnhancer\Service\CssPrecedence::RAISE), 'rules of the app, raised like the design');
		$v1 = $themes->version();
		$this->store([$this->design(['css' => ":root { --nxs-gap: 0px; }\n/* nxe-rules: base open */"])], self::ID);
		self::assertTrue($themes->version() !== $v1);
	}

	public function testDesignsOfTheDesignerStandOnWolkenblau(): void {
		$themes = Server::get(ThemeService::class);
		$made = "/*\n * Meer\n * nxs:{\"name\":\"Meer\"}\n */\n:root { --own-test: 1; }";
		foreach (['schmiede', '', 'gone'] as $base) {
			$this->store([$this->design(['base' => $base, 'css' => $made])], self::ID);
			self::assertSame('wolkenblau', $themes->ownDesign(self::ID)['base']);
			self::assertTrue(str_contains($themes->css(), 'theme template "Wolkenblau"'));
		}
		// written by hand: as stored
		$this->store([$this->design(['css' => '/* nxs:{ */ a { color: red }'])], self::ID);
		self::assertSame('schmiede', $themes->ownDesign(self::ID)['base']);
	}

	public function testOwnDesignIsBasePlusOwnCssPlusSupplement(): void {
		$themes = Server::get(ThemeService::class);
		$this->store([$this->design()], self::ID, '.s { color: red }');
		$css = $themes->css();
		self::assertTrue(str_contains($css, 'theme template "Schmiede"'), 'base template first');
		self::assertTrue(strpos($css, '--own-test: 1') > strpos($css, 'theme template "Schmiede"'), 'own CSS after the base');
		self::assertTrue(strpos($css, '.s' . \OCA\NxEnhancer\Service\CssPrecedence::RAISE . ' { color: red }') > strpos($css, '--own-test'), 'supplement last, raised above the template');
		self::assertSame('Test', $themes->activeName());
		$v1 = $themes->version();

		// switching to a template keeps the supplement, drops the own CSS
		$this->store([$this->design()], 'nachtwald', '.s { color: red }');
		$css = $themes->css();
		self::assertTrue(!str_contains($css, '--own-test') && str_contains($css, '{ color: red }') && str_contains($css, '"Nachtwald"'));
		self::assertTrue($themes->version() !== $v1, 'version follows the choice');

		// the own CSS alone changes the version as well
		$this->store([$this->design(['css' => ':root { --own-test: 2; }'])], self::ID, '.s { color: red }');
		self::assertTrue($themes->version() !== $v1, 'version follows the own CSS');

		// a stored base that is not bundled (any more) is ignored, the own CSS still applies
		$this->store([$this->design(['base' => 'gone'])], self::ID);
		self::assertSame('', $themes->ownDesign(self::ID)['base']);
		self::assertTrue(str_starts_with($themes->css(), '/* Own design'));

		// a chosen design that was deleted means no design
		$this->store([], self::ID);
		self::assertSame('', $themes->css());
		self::assertSame(null, $themes->activeName());
	}

	public function testOwnDesignsAreValidated(): void {
		self::assertSame([$this->design()], $this->v('theme_own', [$this->design()]));
		$bad = [
			'id without prefix' => [$this->design(['id' => 'schmiede'])],
			'id with path' => [$this->design(['id' => 'own-../../x'])],
			'unknown base' => [$this->design(['base' => '../manifest'])],
			'base is an own design' => [$this->design(['base' => 'own-other000001'])],
			'external address' => [$this->design(['css' => 'a { background: url(https://evil.example/x.png) }'])],
			'import' => [$this->design(['css' => '@import "x.css";'])],
			'no name' => [$this->design(['name' => ''])],
			'unknown field' => [$this->design(['script' => 'x'])],
			'duplicate id' => [$this->design(), $this->design(['name' => 'B'])],
			'too many' => array_map(fn ($i) => $this->design(['id' => 'own-test000000' . $i, 'name' => "N$i"]), range(0, Schema::OWN_DESIGNS_MAX)),
			'too large together' => array_map(fn ($i) => $this->design(['id' => 'own-big00000' . $i, 'css' => '/*' . str_repeat('x', Schema::CUSTOM_CSS_MAX - 10) . '*/']), range(1, 3)),
		];
		foreach ($bad as $what => $value) {
			self::assertThrows(InvalidSettingException::class, fn () => $this->v('theme_own', $value), $what);
		}
		// a design can be chosen once it is stored, not before
		$this->store([], '');
		self::assertThrows(InvalidSettingException::class, fn () => $this->v('theme_template', self::ID), 'unknown own design');
		$this->store([$this->design()], '');
		self::assertSame(self::ID, $this->v('theme_template', self::ID));
	}

	public function testCustomCssBecomesAnOwnDesignOnce(): void {
		$c = Server::get(IAppConfig::class);
		$marker = $c->getValueBool(Application::APP_ID, MoveCustomCssToOwnDesign::DONE);
		$this->cleanup[] = fn () => $c->setValueBool(Application::APP_ID, MoveCustomCssToOwnDesign::DONE, $marker);

		$c->deleteKey(Application::APP_ID, MoveCustomCssToOwnDesign::DONE);
		$this->store([], 'bronze', ':root { --moved: 1; }');
		Server::get(MoveCustomCssToOwnDesign::class)->run(new \OC\Migration\NullOutput());
		$c->clearCache();
		$own = array_values(Server::get(ThemeService::class)->ownDesigns());
		self::assertSame(1, count($own));
		self::assertSame(['bronze', ':root { --moved: 1; }'], [$own[0]['base'], $own[0]['css']]);
		self::assertSame($own[0]['id'], $c->getValueString(Application::APP_ID, 'theme_template', ''), 'the moved design is chosen');
		self::assertSame('', $c->getValueString(Application::APP_ID, 'theme_custom_css', '', true), 'nothing applies twice');
		// the look stays the same
		self::assertTrue(str_contains(Server::get(ThemeService::class)->css(), '"Bronze"'));

		// a supplement written afterwards stays a supplement
		$c->setValueString(Application::APP_ID, 'theme_custom_css', '.later {}', true);
		Server::get(MoveCustomCssToOwnDesign::class)->run(new \OC\Migration\NullOutput());
		$c->clearCache();
		self::assertSame(1, count(Server::get(ThemeService::class)->ownDesigns()));
		self::assertSame('.later {}', $c->getValueString(Application::APP_ID, 'theme_custom_css', '', true));
	}

	public function testDonationLinkAcceptsOnlyHttps(): void {
		$one = ['@attributes' => ['type' => 'other', 'title' => 'Ko-fi'], '@value' => 'https://ko-fi.com/example'];
		self::assertSame(['url' => 'https://ko-fi.com/example', 'title' => 'Ko-fi'], AboutService::donation($one));
		self::assertSame('https://ko-fi.com/example', AboutService::donation(['javascript:alert(1)', $one])['url'] ?? null, 'several: the first valid one');
		foreach ([null, '', 'http://ko-fi.com/x', 'javascript:alert(1)', 'https://x.example/"onmouseover="a', ['@value' => 'data:text/html,x']] as $bad) {
			self::assertSame(null, AboutService::donation($bad), var_export($bad, true));
		}
		$about = Server::get(AboutService::class);
		self::assertSame(null, $about->info(false)['donation'], 'people do not see the donation link');
		self::assertTrue(str_starts_with((string)$about->info(true)['source'], 'https://'), 'the source is linked');
	}

	public function testPicturesUseNextcloudColoursNotTheActiveDesign(): void {
		$config = Server::get(\OCP\IConfig::class);
		$before = [];
		foreach (['primary_color', 'background_color'] as $key) {
			$before[$key] = $config->getAppValue('theming', $key, "\0");
		}
		try {
			$config->deleteAppValue('theming', 'primary_color');
			$config->deleteAppValue('theming', 'background_color');
			Server::get(IAppConfig::class)->clearCache();
			self::assertSame(['primary' => '#00679e', 'background' => '#00679e'], Server::get(ThemeService::class)->nextcloud(), 'Nextcloud blue without Theming');

			$config->setAppValue('theming', 'primary_color', '#a3c');
			$config->setAppValue('theming', 'background_color', '#112233');
			Server::get(IAppConfig::class)->clearCache();
			// an active design changes the page, never these
			$this->store([$this->design()], self::ID);
			self::assertSame(['primary' => '#aa33cc', 'background' => '#112233'], Server::get(ThemeService::class)->nextcloud(), 'what Theming sets, #rgb widened');
		} finally {
			foreach ($before as $key => $value) {
				if ($value === "\0") {
					$config->deleteAppValue('theming', $key);
				} else {
					$config->setAppValue('theming', $key, $value);
				}
			}
			Server::get(IAppConfig::class)->clearCache();
		}
	}
}
