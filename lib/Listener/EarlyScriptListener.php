<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Listener;

use OCA\NxEnhancer\AppInfo\Application;
use OCA\NxEnhancer\Service\AccessService;
use OCP\EventDispatcher\Event;
use OCP\EventDispatcher\IEventListener;
use OCP\IUserSession;
use OCP\Util;

/**
 * Files lets other apps add their scripts (e.g. the player of the Music app) before the page
 * event, and those run in the order they were added. Ours has to be the first of them, see
 * src/shell/early.ts; it does nothing unless the page also gets the shell with media switched on.
 *
 * @template-implements IEventListener<Event>
 */
class EarlyScriptListener implements IEventListener {
	/** @nc-compat 34-35: event of the Files app, sent before BeforeTemplateRenderedEvent */
	public const EVENT = 'OCA\Files\Event\LoadAdditionalScriptsEvent';

	public function __construct(
		private IUserSession $session,
		private AccessService $access,
	) {
	}

	public function handle(Event $event): void {
		$user = $this->session->getUser();
		if ($user !== null && $this->access->isEnabledFor($user)) {
			Util::addInitScript(Application::APP_ID, 'nxenhancer-early');
			// the app bar too, or it waits for the start scripts of a dozen apps (see PageListener::addShell)
			Util::addInitScript(Application::APP_ID, 'nxenhancer-shell');
		}
	}
}
