<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Tests;

use OCA\NxEnhancer\Config\SettingsService;
use OCA\NxEnhancer\Controller\AdminConfigController;
use OCA\NxEnhancer\Dashboard\WidgetContext;
use OCA\NxEnhancer\Service\ShortcutIconService;
use OCA\NxEnhancer\Service\SvgGuard;
use OCP\App\IAppManager;
use OCP\IGroupManager;
use OCP\IUserSession;
use OCP\Server;

/** Uploaded icons of shared shortcuts; widgets that are not available. */
class ShortcutIconTest extends TestCase {
	private const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">%s</svg>';

	public function testSvgKeepsDrawingsAndRefusesEverythingElse(): void {
		$ok = SvgGuard::clean('<?xml version="1.0"?><!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">'
			. sprintf(self::SVG, '<defs><linearGradient id="a"><stop offset="0" stop-color="#f00"/></linearGradient></defs><style>.x{fill:url(#a)}</style><path class="x" d="M0 0h24v24z" onclick="alert(1)" data-x="1"/><metadata>who</metadata>'));
		self::assertTrue(str_contains($ok, 'd="M0 0h24v24z"') && str_contains($ok, 'url(#a)'), 'drawing is kept');
		self::assertTrue(!str_contains($ok, 'onclick') && !str_contains($ok, 'data-x') && !str_contains($ok, 'who'), 'the rest is gone');
		foreach ([
			'script' => '<script>alert(1)</script>',
			'foreign' => '<foreignObject><body xmlns="http://www.w3.org/1999/xhtml"/></foreignObject>',
			'image' => '<image href="https://evil.example/x.png"/>',
			'use' => '<use href="https://evil.example/x.svg#a"/>',
			'animate' => '<animate attributeName="href" to="javascript:alert(1)"/>',
			'link' => '<a href="javascript:alert(1)"><path d="M0 0"/></a>',
			'style url' => '<path d="M0 0" style="fill:url(https://evil.example/)"/>',
			'import' => '<style>@import "https://evil.example/x.css";</style>',
			'escaped' => '<style>@\69mport "https://evil.example/x.css";</style>',
		] as $name => $body) {
			self::assertThrows(\InvalidArgumentException::class, static fn () => SvgGuard::clean(sprintf(self::SVG, $body)), $name);
		}
		self::assertThrows(\InvalidArgumentException::class, static fn () => SvgGuard::clean('<!DOCTYPE svg [<!ENTITY a "b">]>' . sprintf(self::SVG, '<title>&a;</title>')), 'entities');
		self::assertThrows(\InvalidArgumentException::class, static fn () => SvgGuard::clean('<html><body>x</body></html>'), 'html');
		self::assertThrows(\InvalidArgumentException::class, static fn () => SvgGuard::clean('no picture'), 'text');
	}

	public function testPicturesAreDrawnAnewAndSmall(): void {
		$icons = Server::get(ShortcutIconService::class);
		$im = imagecreatetruecolor(600, 300);
		ob_start();
		imagejpeg($im);
		$id = $icons->add((string)ob_get_clean() . '<?php hidden');
		$this->cleanup[] = static fn () => $icons->find($id)?->delete();
		$file = $icons->find($id);
		self::assertSame($id . '.png', $file?->getName());
		$info = getimagesizefromstring((string)$file?->getContent());
		self::assertSame([128, 64, IMAGETYPE_PNG], array_slice((array)$info, 0, 3));
		self::assertTrue(!str_contains((string)$file?->getContent(), 'hidden'));
		self::assertSame(null, $icons->find('../' . $id));
	}

	public function testSvgThatStatesItsSizeIsStillSvg(): void {
		// PHP 8.5 recognises SVG with width and height in getimagesize(); it must not go the raster way
		$sized = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path d="M1 1"/></svg>';
		self::assertTrue(SvgGuard::isSvg($sized) && SvgGuard::isSvg(sprintf(self::SVG, '')));
		ob_start();
		imagepng(imagecreatetruecolor(4, 4));
		self::assertSame(false, SvgGuard::isSvg((string)ob_get_clean()));
		$icons = Server::get(ShortcutIconService::class);
		$id = $icons->add($sized);
		$file = $icons->find($id);
		$this->cleanup[] = static fn () => $file?->delete();
		self::assertSame($id . '.svg', $file?->getName());
		self::assertTrue(str_contains((string)$file?->getContent(), '<path'));
	}

	public function testPictureFollowsItsShortcut(): void {
		$icons = Server::get(ShortcutIconService::class);
		$api = Server::get(AdminConfigController::class);
		$g = Server::get(IGroupManager::class)->createGroup('nxe-test-group-' . bin2hex(random_bytes(3)));
		$this->cleanup[] = static fn () => $g?->delete();
		$in = $this->tempUser('in');
		$out = $this->tempUser('out');
		$g?->addUser($in);
		[$a, $b] = [$icons->add(sprintf(self::SVG, '<path d="M1 1"/>')), $icons->add(sprintf(self::SVG, '<path d="M2 2"/>'))];
		$this->cleanup[] = static fn () => [$icons->find($a)?->delete(), $icons->find($b)?->delete()];
		// whatever the instance has already stays in the list, so its pictures are not touched
		$before = (array)Server::get(SettingsService::class)->adminValue('shared_shortcuts');
		$rec = ['id' => 'iconitem1', 'title' => 'A', 'url' => '/apps/files/', 'image' => $a, 'tint' => true, 'groups' => [$g?->getGID()]];
		self::assertSame(200, $api->set(['shared_shortcuts' => [...$before, $rec]])->getStatus());
		self::assertTrue($icons->forUser($in, $a) !== null, 'the group gets it');
		self::assertSame(null, $icons->forUser($out, $a), 'others do not');
		self::assertTrue($icons->find($b) !== null, 'a fresh upload waits for its shortcut');
		// other settings leave the pictures alone
		$api->set(['rail_max_pinned' => 12]);
		self::assertTrue($icons->find($a) !== null);
		// a new picture replaces the old one
		$api->set(['shared_shortcuts' => [...$before, ['image' => $b] + $rec]]);
		self::assertTrue($icons->find($a) === null && $icons->find($b) !== null, 'replaced picture is deleted');
		// the shortcut goes, and its picture with it
		$api->set(['shared_shortcuts' => $before]);
		self::assertSame(null, $icons->find($b), 'picture of a deleted shortcut is deleted');
		self::assertSame(400, $api->set(['shared_shortcuts' => [['image' => '../../config'] + $rec]])->getStatus());
	}

	public function testUnavailableWidgetsNameTheAppsTheyNeed(): void {
		$u = $this->tempUser();
		$session = Server::get(IUserSession::class);
		$before = $session->getUser();
		$session->setUser($u);
		$this->cleanup[] = static fn () => $session->setUser($before);
		$apps = Server::get(IAppManager::class);
		$names = array_column(Server::get(WidgetContext::class)->unavailable(), 'needs', 'id');
		self::assertSame(!$apps->isEnabledForUser('notes', $u), isset($names['nxenhancer-notes']));
		self::assertTrue(!isset($names['nxenhancer-storage']), 'needs no app');
		self::assertTrue(!isset($names['nxenhancer-log']) && !isset($names['nxenhancer-health']), 'nothing about admin widgets for others');
	}
}
