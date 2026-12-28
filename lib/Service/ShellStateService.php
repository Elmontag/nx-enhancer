<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Service;

use OCA\NxEnhancer\Config\Schema;
use OCA\NxEnhancer\Config\SettingsService;
use OCP\App\IAppManager;
use OCP\Defaults;
use OCP\IUser;

/**
 * Everything the browser shell needs, computed once per page on the server:
 * effective features (administrator switches combined with personal choices),
 * the user's rail and the navigation they are allowed to see.
 */
class ShellStateService {
	/** Apps whose public APIs the shell's actions use; the browser only offers what is enabled. */
	private const ACTION_APPS = ['calendar', 'tasks', 'notes', 'user_status', 'theming', 'deck', 'spreed', 'weather_status'];

	public function __construct(
		private SettingsService $settings,
		private NavigationService $navigation,
		private AccessService $access,
		private Defaults $defaults,
		private AudienceService $audience,
		private IAppManager $appManager,
		private ThemeService $themes,
		private BackgroundChoice $background,
	) {
	}

	/** @return array<string, mixed> */
	public function build(IUser $user): array {
		// large values (custom CSS, history) are read only where they are needed
		$admin = $this->settings->adminValues(false);
		$mine = $this->settings->userValues($user->getUID(), false);
		$features = [];
		foreach (Schema::FEATURES as $f) {
			$features[$f] = (bool)$admin['feature_' . $f];
		}
		$features['media'] = $features['media'] && (bool)$mine['media_continue'];
		$features['toasts'] = $features['toasts'] && (bool)$mine['toasts_bottom'];
		$features['hero'] = $features['dashboard'] && (bool)$mine['dashboard_hero'];
		$features['continuity'] = $features['continuity'] && (bool)$mine['recent_sync'];
		// display flags travel in the same meta element so the first paint is already right
		$features['large'] = $mine['ui_density'] === 'large';
		$features['labels'] = $features['rail'] && $mine['rail_names'] === 'always';
		$features['names'] = $features['rail'] && in_array($mine['rail_names'], ['hover', 'tag'], true);
		// without a theme there is no scene; the layout then keeps Nextcloud's own background
		$features['bare'] = !$this->themes->hasTheme();

		$announcements = [];
		$dismissed = [];
		if ($features['announcements']) {
			// only ids that still exist, so the stored list stays short
			$dismissed = array_values(array_intersect((array)$mine['dismissed_announcements'], $this->audience->announcementIds()));
			$announcements = array_values(array_filter(
				$this->audience->announcements($user),
				static fn (array $a): bool => !$a['dismissible'] || !in_array($a['id'], $dismissed, true),
			));
		}
		$enabledApps = [];
		foreach (self::ACTION_APPS as $app) {
			$enabledApps[$app] = $this->appManager->isEnabledForUser($app, $user);
		}

		return [
			'user' => [
				'uid' => $user->getUID(),
				'displayName' => $user->getDisplayName(),
				'isAdmin' => $this->access->isAdmin($user),
			],
			'instanceName' => $this->defaults->getName(),
			'features' => $features,
			'lineIcons' => (bool)$mine['line_icons'],
			'rail' => [
				'pinned' => $mine['rail_customized'] ? $mine['rail_pinned'] : $this->audience->railDefault($user),
				'customized' => (bool)$mine['rail_customized'],
				'max' => (int)$admin['rail_max_pinned'],
			],
			'seenApps' => $mine['seen_apps'],
			'firstRun' => !$mine['rail_customized'] && $mine['seen_apps'] === [],
			'paletteProviders' => $admin['palette_providers'],
			'dashboardSizes' => (object)$mine['dashboard_sizes'],
			'dashboardPlaces' => ['nxenhancer-today' => $mine['today_place'], 'nxenhancer-capture' => $mine['capture_place']],
			'dashboardFixed' => array_values(array_intersect(['today_place', 'capture_place'], $this->settings->lockedKeys())),
			'focus' => $mine['focus'][0] ?? null,
			'apps' => $this->navigation->apps(),
			'canOptOut' => (bool)$admin['allow_optout'],
			'canBackground' => $enabledApps['theming'] && !$this->background->userThemingDisabled(),
			'announcements' => $announcements,
			'dismissedAnnouncements' => $dismissed,
			'shortcuts' => [
				'own' => $features['shortcuts'] ? $mine['shortcuts'] : [],
				'shared' => $features['shortcuts'] ? $this->audience->sharedShortcuts($user) : [],
				'inRail' => $features['shortcuts'] && (bool)$mine['rail_shortcuts'],
			],
			'display' => ['density' => $mine['ui_density'], 'names' => $mine['rail_names']],
			'enabledApps' => $enabledApps,
		];
	}
}
