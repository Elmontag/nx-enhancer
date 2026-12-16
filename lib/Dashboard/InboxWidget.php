<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Dashboard;

class InboxWidget extends BaseWidget {
	protected function key(): string {
		return 'inbox';
	}

	public function getTitle(): string {
		return $this->ctx->l->t('Waiting for you');
	}

	public function getOrder(): int {
		return 5;
	}

	public function sourceApps(): array {
		return ['notifications', 'spreed', 'forms', 'calendar', 'activity'];
	}
}
