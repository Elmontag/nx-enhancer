<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Dashboard;

class UpcomingWidget extends BaseWidget {
	protected function key(): string {
		return 'upcoming';
	}

	public function getTitle(): string {
		return $this->ctx->l->t('Upcoming events');
	}

	public function getOrder(): int {
		return 3;
	}

	public function sourceApps(): array {
		return ['calendar'];
	}
}
