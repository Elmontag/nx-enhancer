<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Dashboard;

class FavoritesWidget extends BaseWidget {
	protected function key(): string {
		return 'favorites';
	}

	public function getTitle(): string {
		return $this->ctx->l->t('Favorites');
	}

	public function getOrder(): int {
		return 8;
	}
}
