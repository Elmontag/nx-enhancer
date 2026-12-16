<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Dashboard;

use OCA\NxEnhancer\AppInfo\Application;
use OCP\Dashboard\IConditionalWidget;
use OCP\Dashboard\IIconWidget;
use OCP\Dashboard\IWidget;

/**
 * Widgets render in the browser through OCA.Dashboard.register(); data is
 * loaded there with the user's own permissions from public APIs.
 */
abstract class BaseWidget implements IWidget, IIconWidget, IConditionalWidget {
	public function __construct(
		protected WidgetContext $ctx,
	) {
	}

	/** Short key, also used for the icon file img/widget-<key>.svg */
	abstract protected function key(): string;

	public function adminOnly(): bool {
		return false;
	}

	/**
	 * Apps the widget gets its content from: it is offered when at least one of them is
	 * enabled for the person (empty: always). So the start page scales with the apps installed.
	 *
	 * @return list<string>
	 */
	public function sourceApps(): array {
		return [];
	}

	public function getId(): string {
		return Application::APP_ID . '-' . $this->key();
	}

	public function getIconClass(): string {
		return 'icon-nxenhancer-' . $this->key();
	}

	public function getIconUrl(): string {
		return $this->ctx->urls->getAbsoluteURL($this->ctx->urls->imagePath(Application::APP_ID, 'widget-' . $this->key() . '.svg'));
	}

	public function getUrl(): ?string {
		return null;
	}

	public function isEnabled(): bool {
		return $this->ctx->enabled($this->adminOnly()) && $this->ctx->anyAppEnabled($this->sourceApps());
	}

	public function load(): void {
		$this->ctx->load();
	}
}
