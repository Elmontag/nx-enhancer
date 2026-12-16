<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Dashboard;

class NotesWidget extends BaseWidget {
	protected function key(): string {
		return 'notes';
	}

	public function getTitle(): string {
		return $this->ctx->l->t('Notes');
	}

	public function getOrder(): int {
		return 7;
	}

	public function sourceApps(): array {
		return ['notes'];
	}
}
