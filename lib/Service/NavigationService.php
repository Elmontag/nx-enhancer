<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Service;

use OCP\INavigationManager;
use OCP\IURLGenerator;

/**
 * The apps the current user may open, as Nextcloud's own navigation lists them.
 * Works for every app, known or not: nothing here is app-specific.
 */
class NavigationService {
	public function __construct(
		private INavigationManager $navigation,
		private IURLGenerator $urls,
	) {
	}

	/** @return list<array{id: string, app: string, name: string, href: string, icon: string, order: int, unread: int, active: bool}> */
	public function apps(): array {
		$out = [];
		foreach ($this->navigation->getAll(INavigationManager::TYPE_APPS) as $e) {
			$id = (string)($e['id'] ?? '');
			$href = $this->localPath((string)($e['href'] ?? ''));
			if (preg_match('/^[a-z0-9_.-]{1,64}$/', $id) !== 1 || $href === null) {
				continue;
			}
			$out[] = [
				'id' => $id,
				'app' => (string)($e['app'] ?? $id),
				'name' => mb_substr(trim((string)($e['name'] ?? $id)), 0, 80),
				'href' => $href,
				'icon' => $this->localPath((string)($e['icon'] ?? '')) ?? '',
				'order' => (int)($e['order'] ?? 100),
				'unread' => max(0, (int)($e['unread'] ?? 0)),
				'active' => (bool)($e['active'] ?? false),
			];
		}
		usort($out, static fn (array $a, array $b): int => $a['order'] <=> $b['order']);
		return $out;
	}

	/**
	 * Accepts only links into this instance and returns them as absolute paths.
	 */
	private function localPath(string $url): ?string {
		if ($url === '') {
			return null;
		}
		$p = parse_url($this->urls->getAbsoluteURL('/'));
		$origin = ($p['scheme'] ?? 'https') . '://' . ($p['host'] ?? '') . (isset($p['port']) ? ':' . $p['port'] : '');
		if (str_starts_with($url, $origin . '/')) {
			$url = substr($url, strlen($origin));
		}
		if (!str_starts_with($url, '/') || str_starts_with($url, '//') || str_contains($url, '\\') || preg_match('/[\x00-\x1F\x7F]/', $url) === 1) {
			return null;
		}
		return $url;
	}
}
