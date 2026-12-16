<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Dashboard;

class CloudStorageWidget extends BaseWidget {
	protected function key(): string {
		return 'cloudstorage';
	}

	public function getTitle(): string {
		return $this->ctx->l->t('Storage of the cloud');
	}

	public function getOrder(): int {
		return 26;
	}

	public function adminOnly(): bool {
		return true;
	}
}
