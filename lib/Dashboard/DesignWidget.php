<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Dashboard;

class DesignWidget extends BaseWidget {
	protected function key(): string {
		return 'design';
	}

	public function getTitle(): string {
		return $this->ctx->l->t('Design');
	}

	public function getOrder(): int {
		return 24;
	}

	public function adminOnly(): bool {
		return true;
	}
}
