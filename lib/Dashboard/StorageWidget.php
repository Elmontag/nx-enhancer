<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Dashboard;

class StorageWidget extends BaseWidget {
	protected function key(): string {
		return 'storage';
	}

	public function getTitle(): string {
		return $this->ctx->l->t('Your storage');
	}

	public function getOrder(): int {
		return 9;
	}
}
