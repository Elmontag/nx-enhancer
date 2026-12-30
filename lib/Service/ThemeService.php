<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Service;

use OCA\NxEnhancer\AppInfo\Application;
use OCA\NxEnhancer\Config\CssGuard;
use OCA\NxEnhancer\Config\Schema;
use OCP\App\IAppManager;
use OCP\IAppConfig;
use OCP\IL10N;

/**
 * Theme templates shipped in themes/ plus the administrator's own CSS.
 * All templates share one frame (themes/frame.css); a template file only holds its scenes and
 * colors, which are put into the frame here. Fonts are linked files of the app: every design can
 * use them by name, and browsers only load those that are really used.
 * Only files listed in the manifest are ever read; ids are checked against
 * a strict pattern, so no request value can reach the file system.
 */
class ThemeService {
	private const ID_PATTERN = '/^[a-z0-9-]{1,64}$/D';
	private const NEXTCLOUD_BLUE = '#00679e';
	/** The line the designer writes its settings into, and the template its designs are drawn on. */
	private const FROM_DESIGNER = '/^ \* nxs:\{/m';
	private const DESIGNER_BASE = 'wolkenblau';
	/** Block of a template file → mark in the frame that it replaces. */
	private const PARTS = [':root' => 'root', '.light' => 'light', '.dark' => 'dark'];

	/** @var array<string, array{id: string, name: string, description: string, primary: string, background: string, file: string, hash: string, fonts: list<string>}>|null */
	private ?array $templates = null;

	public function __construct(
		private IAppManager $appManager,
		private IAppConfig $appConfig,
		private IL10N $l,
	) {
	}

	/** @return array<string, array{id: string, name: string, description: string, primary: string, background: string, file: string, hash: string, fonts: list<string>}> */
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
				'fonts' => array_values(array_filter(is_array($t['fonts'] ?? null) ? $t['fonts'] : [], is_string(...))),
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
		$frame = @file_get_contents($this->dir() . '/frame.css');
		return $css === false || $frame === false ? '' : self::compose($css, $frame);
	}

	/** The complete stylesheet of a template; '' if a part is missing (better Nextcloud's look than half a design). */
	private static function compose(string $css, string $frame): string {
		$marks = [];
		foreach (self::PARTS as $block => $mark) {
			$values = self::block($css, $block);
			if ($values === null) {
				return '';
			}
			$marks['/* @' . $mark . ' */'] = $values;
		}
		return substr($css, 0, (int)strpos($css, '*/') + 2) . "\n" . strtr($frame, $marks);
	}

	/** The values in one block of a template file, null if it is not there. */
	private static function block(string $css, string $block): ?string {
		$open = "\n" . $block . " {\n";
		$start = strpos($css, $open);
		$end = $start === false ? false : strpos($css, "\n}", $start);
		return $end === false ? null : trim(substr($css, $start + strlen($open), $end - $start - strlen($open)));
	}

	/**
	 * What a small picture of a template is drawn in, by day and by night, out of the template
	 * itself. Reads its file, so only for the page that shows the pictures.
	 *
	 * @return array{light: array<string, string>, dark: array<string, string>}
	 */
	public function look(string $id): array {
		$t = $this->template($id);
		$css = $t === null ? '' : (string)@file_get_contents($this->dir() . '/' . $t['file']);
		$scenes = self::block($css, ':root') ?? '';
		$value = static fn (string $block, string $name): string => preg_match('/^\s*' . $name . ':\s*(.+);$/m', $block, $m) === 1 ? $m[1] : '';
		$out = [];
		foreach (['light' => 'day', 'dark' => 'night'] as $mode => $time) {
			$values = self::block($css, '.' . $mode) ?? '';
			$rail = self::color($value($values, '--theme-chrome'));
			$out[$mode] = [
				'primary' => self::color($value($values, '--color-primary-element')),
				'background' => self::color($value($values, '--theme-ground-plain')),
				// the scene shows through the app bar
				'rail' => $rail === '' ? '' : $rail . '80',
				'card' => self::color($value($values, '--color-main-background')),
				'scene' => $value($scenes, '--theme-scene-' . $time),
			];
		}
		return $out;
	}

	/**
	 * Fonts of the app that the chosen design uses, with their address. A font that own CSS
	 * brings itself is left to it.
	 *
	 * @return list<array{family: string, weight: string, url: string}>
	 */
	public function fonts(): array {
		$id = $this->activeId();
		$own = $this->ownDesign($id);
		$names = $this->template($own['base'] ?? $id)['fonts'] ?? [];
		$css = ($own['css'] ?? '') . $this->customCss();
		$brought = preg_match_all('/@font-face\s*\{[^}]*?font-family:\s*["\']?([^;"\'}]+)/i', $css, $m) ? array_map(trim(...), $m[1]) : [];
		$raw = @file_get_contents($this->dir() . '/fonts/fonts.json');
		$list = $raw === false ? [] : json_decode($raw, true);
		$out = [];
		foreach (is_array($list) ? $list : [] as $f) {
			if (!in_array($f['family'], $brought, true) && (in_array($f['family'], $names, true) || str_contains($css, $f['family']))) {
				$out[] = ['family' => $f['family'], 'weight' => $f['weight'], 'url' => $this->webPath() . '/themes/fonts/' . $f['file'] . '?v=' . $this->appManager->getAppVersion(Application::APP_ID)];
			}
		}
		return $out;
	}

	private function fontFaces(): string {
		return implode("\n", array_map(
			static fn (array $f) => "@font-face { font-family: '{$f['family']}'; font-weight: {$f['weight']}; font-display: swap; src: url(\"{$f['url']}\") format('woff2'); }",
			$this->fonts(),
		));
	}

	/**
	 * Own designs of the administration: a bundled template as base (or none) plus own CSS. They are
	 * chosen like a template, so switching between all of them works; the supplement CSS applies to each.
	 * Those of the designer always stand on the template they are drawn on (as in design.ts).
	 *
	 * @return array<string, array{id: string, name: string, base: string, css: string}>
	 */
	public function ownDesigns(): array {
		$out = [];
		foreach ($this->appConfig->getValueArray(Application::APP_ID, 'theme_own', [], true) as $d) {
			if (!is_array($d) || !is_string($d['id'] ?? null) || preg_match(Schema::OWN_DESIGN_PATTERN, $d['id']) !== 1) {
				continue;
			}
			$css = is_string($d['css'] ?? null) ? $d['css'] : '';
			$base = preg_match(self::FROM_DESIGNER, $css) === 1 ? self::DESIGNER_BASE : ($d['base'] ?? null);
			$base = is_string($base) && $this->template($base) !== null ? $base : '';
			$out[$d['id']] = ['id' => $d['id'], 'name' => (string)($d['name'] ?? ''), 'base' => $base, 'css' => $css];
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

	/**
	 * CSS of the administration as it is served: rules filled in, raised above the template.
	 */
	private function served(string $css): string {
		return CssPrecedence::raise(DesignRules::fill($css, $this->dir() . '/rules'));
	}

	/**
	 * What is wrong with CSS somebody wants to save, null if it is fine. Reads it twice: as it was
	 * sent, and as it will be served, because rewriting must never turn text into rules.
	 */
	public function cssProblem(string $css): ?string {
		return CssGuard::problem($css) ?? CssGuard::problem(PageMarks::fast($this->served($css)));
	}

	public function css(): string {
		$parts = [];
		$id = $this->activeId();
		if (($own = $this->ownDesign($id)) !== null) {
			if ($own['base'] !== '') {
				$parts[] = $this->templateCss($own['base']);
			}
			$parts[] = "/* Own design (Administration → NX Enhancer → Design) */\n" . $this->served($own['css']);
		} elseif ($id !== '') {
			$parts[] = $this->templateCss($id);
		}
		if (($custom = $this->customCss()) !== '') {
			$parts[] = "/* Supplement for every design */\n" . CssPrecedence::raise($custom);
		}
		if ($parts !== [] && ($fonts = $this->fontFaces()) !== '') {
			$parts[] = "/* Fonts of the app */\n" . $fonts;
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
			$this->appManager->getAppVersion(Application::APP_ID), 'marks', $id, $base, $this->template($base)['hash'] ?? '', $own['css'] ?? '', DesignRules::hash($own['css'] ?? '', $this->dir() . '/rules'), $this->customCss(), $this->webPath(),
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

	private function webPath(): string {
		return $this->appManager->getAppWebPath(Application::APP_ID);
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
