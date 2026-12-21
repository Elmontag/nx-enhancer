<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Tests;

use OCA\NxEnhancer\Config\SettingsService;
use OCA\NxEnhancer\Controller\ManifestController;
use OCA\NxEnhancer\Service\AudienceService;
use OCA\NxEnhancer\Service\ManifestService;
use OCA\NxEnhancer\Service\NavigationService;
use OCP\Defaults;
use OCP\Files\AppData\IAppDataFactory;
use OCP\IAppConfig;
use OCP\IConfig;
use OCP\INavigationManager;
use OCP\IRequest;
use OCP\IURLGenerator;
use OCP\IUserSession;
use OCP\Server;
use Psr\Log\LoggerInterface;

/** The web app manifest of the whole cloud and its icons. */
class ManifestTest extends TestCase {
	/** The service with a fixed navigation: on the command line Nextcloud loads only some apps */
	private static function service(): ManifestService {
		$nav = new class(Server::get(INavigationManager::class), Server::get(IURLGenerator::class)) extends NavigationService {
			public function apps(): array {
				$app = static fn (string $id, string $name, int $order): array => ['id' => $id, 'app' => $id, 'name' => $name, 'href' => "/apps/$id/", 'icon' => '', 'order' => $order, 'unread' => 0, 'active' => false];
				return [$app('dashboard', 'Dashboard', 1), $app('files', 'Files', 2)];
			}
		};
		return new ManifestService(
			Server::get(Defaults::class), Server::get(IURLGenerator::class), Server::get(IConfig::class), Server::get(IAppConfig::class),
			Server::get(IAppDataFactory::class)->get('nxenhancer'), Server::get(SettingsService::class), Server::get(AudienceService::class),
			$nav, Server::get(LoggerInterface::class),
		);
	}

	public function testOneAppForTheWholeCloud(): void {
		$m = Server::get(ManifestService::class)->manifest(null);
		self::assertSame($m['scope'], $m['id'], 'id and scope: the whole cloud');
		self::assertTrue(str_ends_with((string)$m['scope'], '/'));
		self::assertTrue(str_starts_with((string)$m['start_url'], '/') && !str_contains((string)$m['start_url'], '://'), 'start_url is a path');
		self::assertTrue(in_array($m['display'], ['standalone', 'browser'], true));
		self::assertSame([], $m['shortcuts'], 'no shortcuts without a person');
		if (ManifestService::canDraw()) {
			$sizes = array_map(static fn (array $i): string => $i['sizes'] . ' ' . $i['purpose'] . ' ' . $i['type'], $m['icons']);
			self::assertSame(['192x192 any image/png', '512x512 any image/png', '512x512 maskable image/png'], $sizes);
			foreach ($m['icons'] as $i) {
				self::assertSame(1, substr_count((string)$i['src'], '?'), 'one query: ' . $i['src']);
			}
		}
	}

	public function testShortcutsAreThePinnedAppsOfThePerson(): void {
		$user = $this->tempUser('manifest');
		Server::get(SettingsService::class)->setUser($user->getUID(), ['rail_customized' => true, 'rail_pinned' => ['files', 'no-such-app', 'dashboard']]);
		$s = self::service()->shortcuts($user);
		self::assertSame([['name' => 'Files', 'url' => '/apps/files/'], ['name' => 'Dashboard', 'url' => '/apps/dashboard/']], $s, 'in their order, unknown ones left out');
	}

	public function testWithoutAChoiceTheFirstAppsAsInTheRail(): void {
		$user = $this->tempUser('manifest');
		Server::get(SettingsService::class)->setUser($user->getUID(), ['rail_customized' => true, 'rail_pinned' => ['no-such-app']]);
		self::assertSame(['/apps/dashboard/', '/apps/files/'], array_column(self::service()->shortcuts($user), 'url'));
	}

	public function testManifestIsPersonalOnlyForThePerson(): void {
		$session = Server::get(IUserSession::class);
		$before = $session->getUser();
		$user = $this->tempUser('manifest');
		Server::get(SettingsService::class)->setUser($user->getUID(), ['rail_customized' => true, 'rail_pinned' => ['files']]);
		$session->setUser($user);
		try {
			$r = (new ManifestController('nxenhancer', Server::get(IRequest::class), self::service(), $session))->manifest();
			self::assertSame(1, count($r->getData()['shortcuts']));
			self::assertTrue(str_contains((string)($r->getHeaders()['Cache-Control'] ?? ''), 'private'), 'personal: not for shared caches');
			self::assertTrue(str_starts_with((string)($r->getHeaders()['Content-Type'] ?? ''), 'application/manifest+json'));
		} finally {
			$session->setUser($before);
		}
	}

	public function testIconsArePngOfTheRightSize(): void {
		if (!ManifestService::canDraw()) {
			return;
		}
		$svc = Server::get(ManifestService::class);
		foreach ([[192, false], [512, false], [512, true]] as [$size, $maskable]) {
			$png = $svc->icon($size, $maskable);
			$info = getimagesizefromstring($png);
			self::assertSame([$size, $size, IMAGETYPE_PNG], [$info[0] ?? 0, $info[1] ?? 0, $info[2] ?? 0], "$size " . ($maskable ? 'maskable' : 'any'));
		}
		self::assertThrows(\InvalidArgumentException::class, static fn () => $svc->icon(64, false), 'only offered sizes');
		self::assertSame(404, Server::get(ManifestController::class)->icon(4096)->getStatus());
	}

	public function testSvgIsDrawnSharpAndMaskableIconsAreFull(): void {
		if (!ManifestService::canDraw()) {
			return;
		}
		// states its size (PHP 8.5 then knows it as SVG) and is far smaller than the icon
		$svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" width="10" height="10"><rect width="5" height="10" fill="#000"/><rect x="5" width="5" height="10" fill="#fff"/></svg>';
		$png = ManifestService::render($svg, 512, 1.0, null, 0.0);
		$im = new \Imagick();
		$im->readImageBlob($png);
		// drawn as vector: the edge in the middle is a step of a few pixels, not a blur over 50
		$grey = 0;
		for ($x = 200; $x < 312; $x++) {
			$l = $im->getImagePixelColor($x, 256)->getColor()['r'];
			$grey += ($l > 30 && $l < 225) ? 1 : 0;
		}
		self::assertTrue($grey <= 4, "sharp edge, $grey grey pixels");
		// maskable: the corners are the background, nothing transparent
		$m = new \Imagick();
		$m->readImageBlob(ManifestService::render($svg, 192, 0.5, '#123456', 0.0));
		$corner = $m->getImagePixelColor(1, 1)->getColor();
		self::assertSame([0x12, 0x34, 0x56, 1], [$corner['r'], $corner['g'], $corner['b'], $corner['a']]);
		// the rounded icon is transparent in its corner
		$r = new \Imagick();
		$r->readImageBlob(ManifestService::render($svg, 192, 0.5, '#123456', 0.22));
		self::assertSame(0, $r->getImagePixelColor(0, 0)->getColor()['a']);
	}

	public function testAnSvgSourceGetsItsSizeWritten(): void {
		$out = ManifestService::sized('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"><path d="M0 0"/></svg>', 400);
		self::assertTrue(str_contains($out, 'width="400"') && str_contains($out, 'height="200"'), $out);
		$out = ManifestService::sized('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="40"/>', 100);
		self::assertTrue(str_contains($out, 'viewBox="0 0 20 40"') && str_contains($out, 'height="100"'), $out);
		self::assertSame('/apps/files/?dir=%2F', ManifestService::path('https://cloud.example/apps/files/?dir=%2F'));
	}
}
