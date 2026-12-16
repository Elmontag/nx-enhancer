<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Dashboard;

class BroadcastWidget extends BaseWidget {
	protected function key(): string {
		return 'broadcast';
	}

	public function getTitle(): string {
		return $this->ctx->l->t('Message to everyone');
	}

	public function getOrder(): int {
		return 27;
	}

	public function adminOnly(): bool {
		return true;
	}

	public function sourceApps(): array {
		return ['notifications'];
	}
}
