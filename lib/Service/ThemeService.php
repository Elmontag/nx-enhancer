<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Service;

use OCA\NxEnhancer\AppInfo\Application;
use OCA\NxEnhancer\Config\Schema;
use OCP\App\IAppManager;
use OCP\IAppConfig;
use OCP\IL10N;

/**
 * Theme templates shipped in themes/ plus the administrator's own CSS.
 * Only files listed in the manifest are ever read; ids are checked against
 * a strict pattern, so no request value can reach the file system.
 */
class ThemeService {
	private const ID_PATTERN = '/^[a-z0-9-]{1,64}$/';
	private const NEXTCLOUD_BLUE = '#00679e';

	/** @var array<string, array{id: string, name: string, description: string, primary: string, background: string, file: string, hash: string}>|null */
	private ?array $templates = null;

	public function __construct(
		private IAppManager $appManager,
		private IAppConfig $appConfig,
		private IL10N $l,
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
				// translated like any text of the app; tools/l10n/extract.py collects them from the manifest
				'description' => $this->l->t((string)($t['description'] ?? '')),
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

	/**
	 * Own designs of the administration: a bundled template as base (or none) plus own CSS. They are
	 * chosen like a template, so switching between all of them works; the supplement CSS applies to each.
	 *
	 * @return array<string, array{id: string, name: string, base: string, css: string}>
	 */
	public function ownDesigns(): array {
		$out = [];
		foreach ($this->appConfig->getValueArray(Application::APP_ID, 'theme_own', [], true) as $d) {
			if (!is_array($d) || !is_string($d['id'] ?? null) || preg_match(Schema::OWN_DESIGN_PATTERN, $d['id']) !== 1) {
				continue;
			}
			$base = is_string($d['base'] ?? null) && $this->template($d['base']) !== null ? $d['base'] : '';
			$out[$d['id']] = ['id' => $d['id'], 'name' => (string)($d['name'] ?? ''), 'base' => $base, 'css' => is_string($d['css'] ?? null) ? $d['css'] : ''];
		}
		return $out;
	}

	public function ownDesign(string $id): ?array {
		return str_starts_with($id, Schema::OWN_DESIGN_PREFIX) ? ($this->ownDesigns()[$id] ?? null) : null;
	}

	/** Name of the chosen design, or null when none is chosen. */
	public function activeName(): ?string {
		$id = $this->activeId();
		return $this->ownDesign($id)['name'] ?? $this->template($id)['name'] ?? null;
	}

	public function hasTheme(): bool {
		return $this->activeId() !== '' || $this->customCss() !== '';
	}

	public function css(): string {
		$parts = [];
		$id = $this->activeId();
		if (($own = $this->ownDesign($id)) !== null) {
			if ($own['base'] !== '') {
				$parts[] = $this->templateCss($own['base']);
			}
			$parts[] = "/* Own design (Administration → NX Enhancer → Design) */\n" . CssPrecedence::raise(DesignRules::fill($own['css'], $this->dir() . '/rules'));
		} elseif ($id !== '') {
			$parts[] = $this->templateCss($id);
		}
		if (($custom = $this->customCss()) !== '') {
			$parts[] = "/* Supplement for every design */\n" . CssPrecedence::raise($custom);
		}
		return PageMarks::fast(implode("\n", $parts));
	}

	/**
	 * Colours of Nextcloud without any design, for the pictures of the choices: what the
	 * administration set under Theming, else Nextcloud's blue. Never those of a user.
	 *
	 * @return array{primary: string, background: string}
	 */
	public function nextcloud(): array {
		$primary = self::color($this->appConfig->getValueString('theming', 'primary_color', '')) ?: self::NEXTCLOUD_BLUE;
		$background = self::color($this->appConfig->getValueString('theming', 'background_color', '')) ?: $primary;
		return ['primary' => $primary, 'background' => $background];
	}

	/** Changes whenever the served CSS changes; used to version the URL. */
	public function version(): string {
		$id = $this->activeId();
		$own = $this->ownDesign($id);
		$base = $own['base'] ?? $id;
		return substr(hash('sha256', implode('|', [
			$this->appManager->getAppVersion(Application::APP_ID), 'marks', $id, $base, $this->template($base)['hash'] ?? '', $own['css'] ?? '', DesignRules::hash($own['css'] ?? '', $this->dir() . '/rules'), $this->customCss(),
		])), 0, 16);
	}

	/** The chosen bundled template or own design; empty when none is chosen or it is gone. */
	private function activeId(): string {
		$id = $this->appConfig->getValueString(Application::APP_ID, 'theme_template', '');
		return $this->template($id) !== null || $this->ownDesign($id) !== null ? $id : '';
	}

	private function customCss(): string {
		return $this->appConfig->getValueString(Application::APP_ID, 'theme_custom_css', '', true);
	}

	private function dir(): string {
		return $this->appManager->getAppPath(Application::APP_ID) . '/themes';
	}

	/** #rrggbb, also from #rgb as Theming accepts it; '' for anything else. */
	private static function color(mixed $c): string {
		if (is_string($c) && preg_match('/^#[0-9A-Fa-f]{3}$/', $c) === 1) {
			$c = '#' . $c[1] . $c[1] . $c[2] . $c[2] . $c[3] . $c[3];
		}
		return is_string($c) && preg_match('/^#[0-9A-Fa-f]{6}$/', $c) === 1 ? $c : '';
	}
}
