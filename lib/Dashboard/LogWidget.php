<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Dashboard;

class LogWidget extends BaseWidget {
	protected function key(): string {
		return 'log';
	}

	public function getTitle(): string {
		return $this->ctx->l->t('Log');
	}

	public function getOrder(): int {
		return 23;
	}

	public function adminOnly(): bool {
		return true;
	}

	public function sourceApps(): array {
		return ['logreader'];
	}
}
