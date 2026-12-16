<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Tests;

use OCA\NxEnhancer\Config\SettingsService;
use OCA\NxEnhancer\Migration\MigrateRailLabels;
use OCA\NxEnhancer\Migration\Version1100Date20261216000000;
use OCA\NxEnhancer\Service\BackgroundChoice;
use OCP\Config\IUserConfig;
use OCP\IAppConfig;
use OCP\Migration\IOutput;
use OCP\Server;

/** Which background counts, and what an update from 1.0 carries over. */
class BackgroundTest extends TestCase {
	/** Puts Nextcloud's own theming values back after the test. */
	private function keepTheming(): IAppConfig {
		$c = Server::get(IAppConfig::class);
		$disabled = $c->hasKey('theming', 'disable-user-theming') ? $c->getValueBool('theming', 'disable-user-theming') : null;
		$mime = $c->hasKey('theming', 'backgroundMime') ? $c->getValueString('theming', 'backgroundMime') : null;
		$this->cleanup[] = static function () use ($c, $disabled, $mime): void {
			$disabled === null ? $c->deleteKey('theming', 'disable-user-theming') : $c->setValueBool('theming', 'disable-user-theming', $disabled);
			$mime === null ? $c->deleteKey('theming', 'backgroundMime') : $c->setValueString('theming', 'backgroundMime', $mime);
		};
		return $c;
	}

	public function testOrderPersonAdministrationTemplate(): void {
		$c = $this->keepTheming();
		$u = $this->tempUser();
		$uc = Server::get(IUserConfig::class);
		$b = Server::get(BackgroundChoice::class);
		$c->setValueBool('theming', 'disable-user-theming', false);
		$c->deleteKey('theming', 'backgroundMime');
		self::assertSame(BackgroundChoice::SCENE, $b->for($u), 'nothing chosen: the scene of the template');
		self::assertSame(BackgroundChoice::SCENE, $b->for(null));
		$c->setValueString('theming', 'backgroundMime', 'backgroundColor');
		self::assertSame(BackgroundChoice::NONE, $b->for($u), 'removed by the administration');
		$c->setValueString('theming', 'backgroundMime', 'image/jpeg');
		self::assertSame(BackgroundChoice::IMAGE, $b->for(null));
		$c->setValueString('theming', 'backgroundMime', 'backgroundColor');
		$uc->setValueString($u->getUID(), 'theming', 'background_image', 'custom');
		self::assertSame(BackgroundChoice::IMAGE, $b->for($u), 'the own picture comes first');
		$uc->setValueString($u->getUID(), 'theming', 'background_image', 'color');
		self::assertSame(BackgroundChoice::NONE, $b->for($u));
		$uc->setValueString($u->getUID(), 'theming', 'background_color', '#123456');
		self::assertSame(BackgroundChoice::COLOR, $b->for($u));
		$c->deleteKey('theming', 'backgroundMime');
		$c->setValueBool('theming', 'disable-user-theming', true);
		self::assertSame(BackgroundChoice::SCENE, $b->for($u), 'personal choices are switched off');
	}

	public function testPresetSourcesTellDefaultAndOwnApart(): void {
		$s = Server::get(SettingsService::class);
		$uid = $this->tempUser()->getUID();
		$s->setAdmin(['rail_names' => 'never'], ['rail_names']);
		$s->setUser($uid, ['rail_names' => 'always']);
		$src = $s->presetSources($uid);
		self::assertSame('never', $src['defaults']['rail_names']);
		self::assertSame(['rail_names'], $src['own']);
		$s->setUser($uid, ['rail_names' => null]);
		self::assertSame([], $s->presetSources($uid)['own']);
		self::assertSame('never', $s->userValues($uid)['rail_names']);
	}

	public function testRailLabelsBecomeRailNames(): void {
		$c = Server::get(IAppConfig::class);
		$uc = Server::get(IUserConfig::class);
		$on = $this->tempUser('on')->getUID();
		$off = $this->tempUser('off')->getUID();
		$uc->setValueBool($on, 'nxenhancer', 'rail_labels', true);
		$uc->setValueBool($off, 'nxenhancer', 'rail_labels', false);
		$c->deleteKey('nxenhancer', 'rail_names');
		$c->setValueBool('nxenhancer', 'rail_labels', true);
		$c->setValueArray('nxenhancer', 'locked_keys', ['rail_labels', 'ui_density']);
		$out = new class implements IOutput {
			public function debug(string $message): void {
			}
			public function info($message): void {
			}
			public function warning($message): void {
			}
			public function startProgress($max = 0): void {
			}
			public function advance($step = 1, $description = ''): void {
			}
			public function finishProgress(): void {
			}
		};
		Server::get(MigrateRailLabels::class)->run($out);
		self::assertSame('always', $c->getValueString('nxenhancer', 'rail_names'));
		self::assertSame(['rail_names', 'ui_density'], $c->getValueArray('nxenhancer', 'locked_keys'));
		self::assertSame('always', $uc->getValueString($on, 'nxenhancer', 'rail_names'));
		self::assertSame('never', $uc->getValueString($off, 'nxenhancer', 'rail_names'), 'a person who had switched them off keeps them off');
		self::assertTrue(!$c->hasKey('nxenhancer', 'rail_labels') && !$uc->hasKey($on, 'nxenhancer', 'rail_labels'));
	}

	public function testTodayIsSplitOnce(): void {
		$f = Version1100Date20261216000000::split(...);
		self::assertSame('calendar,notes', $f('calendar,notes'), 'without Today nothing changes');
		self::assertSame('nxenhancer-today,nxenhancer-upcoming,nxenhancer-tasks,notes', $f('nxenhancer-today,notes'));
		$done = 'nxenhancer-today,nxenhancer-capture,nxenhancer-upcoming,nxenhancer-tasks,notes';
		self::assertSame($done, $f('nxenhancer-today,nxenhancer-capture,notes'));
		self::assertSame($done, $f($done));
	}
}
