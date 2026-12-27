<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Dashboard;

use OCA\NxEnhancer\AppInfo\Application;
use OCA\NxEnhancer\Config\SettingsService;
use OCA\NxEnhancer\Service\AccessService;
use OCP\App\IAppManager;
use OCP\AppFramework\Services\IInitialState;
use OCP\IL10N;
use OCP\IURLGenerator;
use OCP\IUserSession;
use OCP\Util;
use Psr\Container\ContainerInterface;

/**
 * Shared services of all widgets; loads the widget bundle once per page.
 */
class WidgetContext {
	/** Apps whose public APIs widgets may use when they are enabled for the user. */
	public const OPTIONAL_APPS = ['calendar', 'tasks', 'deck', 'notes', 'spreed', 'forms', 'notifications', 'activity', 'serverinfo', 'logreader', 'files_sharing', 'user_status'];

	private bool $loaded = false;

	public function __construct(
		public readonly IL10N $l,
		public readonly IURLGenerator $urls,
		private IUserSession $session,
		private AccessService $access,
		private SettingsService $settings,
		private IAppManager $apps,
		private IInitialState $initialState,
		private ContainerInterface $container,
	) {
	}

	public function enabled(bool $adminOnly): bool {
		$user = $this->session->getUser();
		if ($user === null || !$this->settings->adminValue('feature_widgets') || !$this->access->inEnabledGroup($user)) {
			return false;
		}
		return !$adminOnly || $this->access->isAdmin($user);
	}

	/**
	 * @param list<string> $apps
	 */
	public function anyAppEnabled(array $apps): bool {
		if ($apps === []) {
			return true;
		}
		$user = $this->session->getUser();
		if ($user === null) {
			return false;
		}
		foreach ($apps as $app) {
			if ($this->apps->isEnabledForUser($app, $user)) {
				return true;
			}
		}
		return false;
	}

	public function load(): void {
		if ($this->loaded) {
			return;
		}
		$this->loaded = true;
		$user = $this->session->getUser();
		$values = $user === null ? [] : $this->settings->userValues($user->getUID());
		$apps = [];
		foreach (self::OPTIONAL_APPS as $app) {
			$apps[$app] = $user !== null && $this->apps->isEnabledForUser($app, $user);
		}
		$this->initialState->provideInitialState('widgets', [
			'isAdmin' => $user !== null && $this->access->isAdmin($user),
			'hiddenCalendars' => $values['today_hidden_calendars'] ?? [],
			'captureKind' => $values['capture_kind'] ?? '',
			'captureBoard' => $values['capture_board'] ?? 0,
			'inboxHidden' => $values['inbox_hidden'] ?? [],
			'inboxSeen' => $values['inbox_seen'] ?? 0,
			'apps' => $apps,
			'unavailable' => $this->unavailable(),
		]);
		Util::addTranslations(Application::APP_ID);
		Util::addStyle(Application::APP_ID, 'nxenhancer-widgets');
		Util::addScript(Application::APP_ID, 'nxenhancer-widgets');
	}

	/**
	 * Our widgets this person could have if one of the named apps were enabled for them. The
	 * dashboard leaves them out; the dialog of the start page shows them greyed out with the reason.
	 *
	 * @return list<array{id: string, title: string, needs: list<string>}>
	 */
	public function unavailable(): array {
		$out = [];
		foreach (Application::WIDGETS as $class) {
			/** @var BaseWidget $w */
			$w = $this->container->get($class);
			if ($this->enabled($w->adminOnly()) && !$this->anyAppEnabled($w->sourceApps())) {
				$out[] = ['id' => $w->getId(), 'title' => $w->getTitle(), 'needs' => $w->sourceApps()];
			}
		}
		return $out;
	}
}
