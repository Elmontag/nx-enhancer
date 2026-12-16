<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Service;

use OCA\NxEnhancer\Config\SettingsService;
use OCP\AppFramework\Utility\ITimeFactory;
use OCP\IGroupManager;
use OCP\IUser;

/**
 * Decides on the server what the administration addressed to which person:
 * announcements, shared shortcuts and the starting set of apps per group.
 * A person only ever receives entries meant for them; the rest never leaves the server.
 */
class AudienceService {
	public function __construct(
		private SettingsService $settings,
		private IGroupManager $groups,
		private ITimeFactory $time,
	) {
	}

	/** @param list<string> $targets empty means everyone */
	private function addressed(IUser $user, array $targets): bool {
		if ($targets === []) {
			return true;
		}
		return array_intersect($targets, $this->groups->getUserGroupIds($user)) !== [];
	}

	/** @return list<string> ids of all announcements, addressed to anyone */
	public function announcementIds(): array {
		return array_values(array_map(static fn (array $a): string => (string)$a['id'], (array)$this->settings->adminValue('announcements')));
	}

	/** @return list<array{id: string, title: string, body: string, level: string, link: string, dismissible: bool}> */
	public function announcements(IUser $user): array {
		$now = $this->time->getTime();
		$out = [];
		foreach ((array)$this->settings->adminValue('announcements') as $a) {
			$start = (int)($a['start'] ?? 0);
			$end = (int)($a['end'] ?? 0);
			if (($start > 0 && $now < $start) || ($end > 0 && $now >= $end) || !$this->addressed($user, (array)($a['groups'] ?? []))) {
				continue;
			}
			$level = (string)($a['level'] ?? 'info');
			$out[] = [
				'id' => (string)$a['id'],
				'title' => (string)$a['title'],
				'body' => (string)($a['body'] ?? ''),
				'level' => $level,
				'link' => (string)($a['link'] ?? ''),
				// critical messages stay until they expire
				'dismissible' => $level !== 'critical' && (bool)($a['dismissible'] ?? true),
			];
		}
		return $out;
	}

	/** @return list<array{id: string, title: string, url: string, icon: string, image: string, tint: bool}> */
	public function sharedShortcuts(IUser $user): array {
		$out = [];
		foreach ((array)$this->settings->adminValue('shared_shortcuts') as $s) {
			if ($this->addressed($user, (array)($s['groups'] ?? []))) {
				$out[] = ['id' => 'shared-' . (string)$s['id'], 'title' => (string)$s['title'], 'url' => (string)$s['url'], 'icon' => (string)($s['icon'] ?? 'link'), 'image' => (string)($s['image'] ?? ''), 'tint' => (bool)($s['tint'] ?? false)];
			}
		}
		return $out;
	}

	/** The administration's starting set of apps for this person: first matching group, else the general default. */
	public function railDefault(IUser $user): array {
		$mine = $this->groups->getUserGroupIds($user);
		foreach ((array)$this->settings->adminValue('group_rail_defaults') as $g) {
			if (in_array((string)($g['group'] ?? ''), $mine, true)) {
				return array_values((array)($g['apps'] ?? []));
			}
		}
		return array_values((array)$this->settings->adminValue('rail_default_pinned'));
	}
}
