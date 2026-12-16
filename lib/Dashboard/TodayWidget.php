<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Dashboard;

class TodayWidget extends BaseWidget {
	protected function key(): string {
		return 'today';
	}

	public function getTitle(): string {
		return $this->ctx->l->t('Today');
	}

	public function getOrder(): int {
		return 1;
	}

	public function sourceApps(): array {
		return ['calendar'];
	}
}
