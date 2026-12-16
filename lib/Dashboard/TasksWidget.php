<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Dashboard;

class TasksWidget extends BaseWidget {
	protected function key(): string {
		return 'tasks';
	}

	public function getTitle(): string {
		return $this->ctx->l->t('Tasks');
	}

	public function getOrder(): int {
		return 4;
	}

	public function sourceApps(): array {
		return ['tasks', 'deck'];
	}
}
