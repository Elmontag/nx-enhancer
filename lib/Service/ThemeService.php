<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Service;

use OCA\NxEnhancer\AppInfo\Application;
use OCP\App\IAppManager;
use OCP\IAppConfig;

/**
 * Theme templates shipped in themes/ plus the administrator's own CSS.
 * Only files listed in the manifest are ever read; ids are checked against
 * a strict pattern, so no request value can reach the file system.
 */
class ThemeService {
	private const ID_PATTERN = '/^[a-z0-9-]{1,64}$/';

	/** @var array<string, array{id: string, name: string, description: string, primary: string, background: string, file: string, hash: string}>|null */
	private ?array $templates = null;

	public function __construct(
		private IAppManager $appManager,
		private IAppConfig $appConfig,
	) {
	}

	/** @return array<string, array{id: string, name: string, description: string, primary: string, background: string, file: string, hash: string}> */
	public function templates(): array {
		if ($this->templates !== null) {
			return $this->templates;
		}
		$this->templates = [];
		$raw = @file_get_contents($this->dir() . '/manifest.json');
		$list = $raw === false ? [] : json_decode($raw, true);
		foreach (is_array($list) ? $list : [] as $t) {
			if (!is_array($t) || !is_string($t['id'] ?? null) || preg_match(self::ID_PATTERN, $t['id']) !== 1) {
				continue;
			}
			$this->templates[$t['id']] = [
				'id' => $t['id'],
				'name' => (string)($t['name'] ?? $t['id']),
				'description' => (string)($t['description'] ?? ''),
				'primary' => self::color($t['primary'] ?? ''),
				'background' => self::color($t['background'] ?? ''),
				'file' => $t['id'] . '.css',
				'hash' => is_string($t['hash'] ?? null) ? $t['hash'] : '',
			];
		}
		return $this->templates;
	}

	public function template(string $id): ?array {
		return $this->templates()[$id] ?? null;
	}

	public function templateCss(string $id): string {
		$t = $this->template($id);
		if ($t === null) {
			return '';
		}
		$css = @file_get_contents($this->dir() . '/' . $t['file']);
		return $css === false ? '' : $css;
	}

	public function hasTheme(): bool {
		return $this->templateId() !== '' || $this->customCss() !== '';
	}

	public function css(): string {
		$parts = [];
		if (($id = $this->templateId()) !== '') {
			$parts[] = $this->templateCss($id);
		}
		if (($custom = $this->customCss()) !== '') {
			$parts[] = "/* Custom CSS (Administration → Theming) */\n" . $custom;
		}
		return implode("\n", $parts);
	}

	/** Changes whenever the served CSS changes; used to version the URL. */
	public function version(): string {
		$id = $this->templateId();
		return substr(hash('sha256', $this->appManager->getAppVersion(Application::APP_ID) . '|' . $id . '|' . ($this->template($id)['hash'] ?? '') . '|' . $this->customCss()), 0, 16);
	}

	private function templateId(): string {
		$id = $this->appConfig->getValueString(Application::APP_ID, 'theme_template', '');
		return $this->template($id) === null ? '' : $id;
	}

	private function customCss(): string {
		return $this->appConfig->getValueString(Application::APP_ID, 'theme_custom_css', '', true);
	}

	private function dir(): string {
		return $this->appManager->getAppPath(Application::APP_ID) . '/themes';
	}

	private static function color(mixed $c): string {
		return is_string($c) && preg_match('/^#[0-9A-Fa-f]{6}$/', $c) === 1 ? $c : '';
	}
}
