<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Dashboard;

class AccountsWidget extends BaseWidget {
	protected function key(): string {
		return 'accounts';
	}

	public function getTitle(): string {
		return $this->ctx->l->t('Accounts');
	}

	public function getOrder(): int {
		return 25;
	}

	public function adminOnly(): bool {
		return true;
	}
}
