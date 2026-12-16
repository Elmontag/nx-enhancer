<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\AppInfo;

use OCA\NxEnhancer\Config\ConfigLexicon;
use OCA\NxEnhancer\Dashboard\AccountsWidget;
use OCA\NxEnhancer\Dashboard\ActionsWidget;
use OCA\NxEnhancer\Dashboard\BroadcastWidget;
use OCA\NxEnhancer\Dashboard\CaptureWidget;
use OCA\NxEnhancer\Dashboard\CloudStorageWidget;
use OCA\NxEnhancer\Dashboard\ContinueWidget;
use OCA\NxEnhancer\Dashboard\DesignWidget;
use OCA\NxEnhancer\Dashboard\FavoritesWidget;
use OCA\NxEnhancer\Dashboard\HealthWidget;
use OCA\NxEnhancer\Dashboard\InboxWidget;
use OCA\NxEnhancer\Dashboard\LogWidget;
use OCA\NxEnhancer\Dashboard\NotesWidget;
use OCA\NxEnhancer\Dashboard\SecurityWidget;
use OCA\NxEnhancer\Dashboard\StorageWidget;
use OCA\NxEnhancer\Dashboard\TasksWidget;
use OCA\NxEnhancer\Dashboard\TodayWidget;
use OCA\NxEnhancer\Dashboard\UpcomingWidget;
use OCA\NxEnhancer\Listener\EarlyScriptListener;
use OCA\NxEnhancer\Listener\PageListener;
use OCP\AppFramework\App;
use OCP\AppFramework\Bootstrap\IBootContext;
use OCP\AppFramework\Bootstrap\IBootstrap;
use OCP\AppFramework\Bootstrap\IRegistrationContext;
use OCP\AppFramework\Http\Events\BeforeLoginTemplateRenderedEvent;
use OCP\AppFramework\Http\Events\BeforeTemplateRenderedEvent;

class Application extends App implements IBootstrap {
	public const APP_ID = 'nxenhancer';

	public const WIDGETS = [
		TodayWidget::class, CaptureWidget::class, UpcomingWidget::class, TasksWidget::class, InboxWidget::class, ContinueWidget::class, NotesWidget::class,
		FavoritesWidget::class, StorageWidget::class,
		ActionsWidget::class, HealthWidget::class, SecurityWidget::class, LogWidget::class, DesignWidget::class,
		AccountsWidget::class, CloudStorageWidget::class, BroadcastWidget::class,
	];

	public function __construct(array $urlParams = []) {
		parent::__construct(self::APP_ID, $urlParams);
	}

	public function register(IRegistrationContext $context): void {
		$context->registerConfigLexicon(ConfigLexicon::class);
		$context->registerEventListener(BeforeTemplateRenderedEvent::class, PageListener::class);
		// the login page has an event of its own; BeforeTemplateRenderedEvent is not sent there
		$context->registerEventListener(BeforeLoginTemplateRenderedEvent::class, PageListener::class);
		// high priority: before the apps that add scripts of their own
		$context->registerEventListener(EarlyScriptListener::EVENT, EarlyScriptListener::class, 100);
		foreach (self::WIDGETS as $widget) {
			$context->registerDashboardWidget($widget);
		}
	}

	public function boot(IBootContext $context): void {
	}
}
