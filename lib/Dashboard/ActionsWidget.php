<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Dashboard;

class ActionsWidget extends BaseWidget {
	protected function key(): string {
		return 'actions';
	}

	public function getTitle(): string {
		return $this->ctx->l->t('Quick actions');
	}

	public function getOrder(): int {
		return 20;
	}

	public function adminOnly(): bool {
		return true;
	}
}
