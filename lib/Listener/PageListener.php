<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Listener;

use OCA\NxEnhancer\AppInfo\Application;
use OCA\NxEnhancer\Config\SettingsService;
use OCA\NxEnhancer\Service\AccessService;
use OCA\NxEnhancer\Service\BackgroundChoice;
use OCA\NxEnhancer\Service\PageMarks;
use OCA\NxEnhancer\Service\ShellStateService;
use OCA\NxEnhancer\Service\ThemeService;
use OCP\AppFramework\Http\Events\BeforeLoginTemplateRenderedEvent;
use OCP\AppFramework\Http\Events\BeforeTemplateRenderedEvent;
use OCP\AppFramework\Http\TemplateResponse;
use OCP\AppFramework\Services\IInitialState;
use OCP\EventDispatcher\Event;
use OCP\EventDispatcher\IEventListener;
use OCP\IURLGenerator;
use OCP\IUser;
use OCP\IUserSession;
use OCP\Util;
use Psr\Log\LoggerInterface;

/**
 * Adds the theme stylesheet and, for enabled users on regular pages, the shell.
 *
 * @template-implements IEventListener<Event>
 */
class PageListener implements IEventListener {
	private static bool $done = false;

	public function __construct(
		private IUserSession $session,
		private AccessService $access,
		private SettingsService $settings,
		private ShellStateService $state,
		private ThemeService $themes,
		private BackgroundChoice $background,
		private IInitialState $initialState,
		private IURLGenerator $urls,
		private LoggerInterface $logger,
	) {
	}

	public function handle(Event $event): void {
		$login = $event instanceof BeforeLoginTemplateRenderedEvent;
		if (self::$done || (!$login && !$event instanceof BeforeTemplateRenderedEvent)) {
			return;
		}
		self::$done = true;
		try {
			if ($login) {
				// what the start page kept in this tab goes when the session has ended, see src/login.ts
				Util::addScript(Application::APP_ID, 'nxenhancer-login');
				$this->addTheme(null);
				return;
			}
			$this->addTheme($event->isLoggedIn() ? $this->session->getUser() : null);
			$this->addShell($event);
		} catch (\Throwable $e) {
			// never break a page of another app because of the enhancer
			$this->logger->error('NX Enhancer could not prepare the page', ['exception' => $e, 'app' => Application::APP_ID]);
		}
	}

	private function addTheme(?IUser $user): void {
		$edge = $user === null ? $this->settings->adminValue('hero_edge') : $this->settings->userValues($user->getUID(), false)['hero_edge'];
		if ($edge !== 'theme') {
			PageMarks::add('theme-edge', $edge);
		}
		if (!$this->themes->hasTheme() || ($user === null && !$this->settings->adminValue('theme_login'))) {
			return;
		}
		// The stylesheet is the same for everyone; whose background counts is said per page
		$background = $this->background->for($user);
		if ($background !== BackgroundChoice::SCENE) {
			PageMarks::add('theme-bg', $background);
		}
		// loaded along with the page, so the text does not change its font after the first paint
		foreach ($this->themes->fonts() as $font) {
			Util::addHeader('link', ['rel' => 'preload', 'as' => 'font', 'type' => 'font/woff2', 'crossorigin' => 'anonymous', 'href' => $font['url']]);
		}
		Util::addHeader('link', [
			'rel' => 'stylesheet',
			'href' => $this->urls->linkToRoute(Application::APP_ID . '.theme.css', ['v' => $this->themes->version()]),
		]);
	}

	private function addShell(BeforeTemplateRenderedEvent $event): void {
		$user = $this->session->getUser();
		if (!$event->isLoggedIn() || $user === null || $event->getResponse()->getRenderAs() !== TemplateResponse::RENDER_AS_USER) {
			return;
		}
		if (!$this->access->isEnabledFor($user)) {
			return;
		}
		$state = $this->state->build($user);
		$this->initialState->provideInitialState('shell', $state);
		// The layout CSS keys off this mark, so the page renders in its final layout
		// from the first paint; removing it (emergency off switch) restores the original.
		$flags = array_keys(array_filter($state['features']));
		PageMarks::add('nxenhancer-shell', implode(' ', $flags));
		if ($state['features']['rail'] ?? false) {
			// The first picture waits for the header, a few lines further down: without it the change of
			// pages would have no picture of the new bar and show the logo twice (styles/_swap.scss)
			Util::addHeader('link', ['rel' => 'expect', 'href' => '#header', 'blocking' => 'render']);
		}
		Util::addTranslations(Application::APP_ID);
		Util::addStyle(Application::APP_ID, 'nxenhancer-shell');
		if ($state['features']['media'] ?? false) {
			// before the scripts of all apps, see src/shell/early.ts
			Util::addInitScript(Application::APP_ID, 'nxenhancer-early');
		}
		// The first of all scripts, not one after those of the app: the header and our state are in
		// the page by then, so the app bar stands in the first picture (see boot() in src/shell/main.ts)
		Util::addInitScript(Application::APP_ID, 'nxenhancer-shell');
	}
}
