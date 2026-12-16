<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Dashboard;

class CaptureWidget extends BaseWidget {
	protected function key(): string {
		return 'capture';
	}

	public function getTitle(): string {
		return $this->ctx->l->t('Quick capture');
	}

	public function getOrder(): int {
		return 2;
	}

	public function sourceApps(): array {
		return ['notes', 'tasks', 'deck', 'calendar'];
	}
}
