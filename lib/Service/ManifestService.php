<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Service;

use OCA\NxEnhancer\Config\SettingsService;
use OCP\Defaults;
use OCP\Files\IAppData;
use OCP\Files\NotFoundException;
use OCP\Files\SimpleFS\ISimpleFolder;
use OCP\IAppConfig;
use OCP\IConfig;
use OCP\IURLGenerator;
use OCP\IUser;
use OCP\Server;
use Psr\Log\LoggerInterface;

/**
 * One installable app for the whole cloud. Nextcloud gives every app its own manifest
 * (theming, /apps/theming/manifest/<app>), so installing from the files app installs
 * "Files". This one starts on the person's start page, covers the whole cloud and lists
 * the pinned apps as shortcuts of the app icon.
 *
 * Its icons are drawn here as PNG: browsers only install with a raster icon of at least
 * 192 px, and theming hands out an uploaded SVG favicon unchanged as its "PNG" touch icon,
 * which makes the cloud not installable at all.
 */
class ManifestService {
	/** Sizes the browsers ask for: 192 for the home screen, 512 for the splash screen and stores */
	public const SIZES = [192, 512];
	private const FOLDER = 'manifest';
	/** Pinned apps offered as shortcuts: Android shows four, desktops up to ten */
	private const SHORTCUTS = 8;
	/** Apps the rail shows when nobody chose any (src/shell/apps.ts → DEFAULT_PINNED) */
	private const DEFAULT_PINNED = 8;
	/** Largest source picture that is drawn at all */
	private const MAX_PIXELS = 25000000;

	public function __construct(
		private Defaults $defaults,
		private IURLGenerator $urls,
		private IConfig $config,
		private IAppConfig $appConfig,
		private IAppData $appData,
		private SettingsService $settings,
		private AudienceService $audience,
		private NavigationService $navigation,
		private LoggerInterface $logger,
	) {
	}

	/** Changes whenever the look of the cloud changes; part of the icon addresses. */
	public function version(): string {
		return (string)$this->appConfig->getValueInt('theming', 'cachebuster', 0);
	}

	/**
	 * The manifest; shortcuts only for a signed-in person.
	 *
	 * @return array<string, mixed>
	 */
	public function manifest(?IUser $user): array {
		$root = rtrim($this->urls->getWebroot(), '/') . '/';
		$standalone = $this->config->getSystemValueBool('theming.standalone_window.enabled', true);
		$color = $this->defaults->getColorPrimary();
		$name = $this->defaults->getName();
		$v = $this->version();
		$icons = [];
		if (self::canDraw()) {
			foreach (self::SIZES as $size) {
				$icons[] = ['src' => $this->urls->linkToRoute('nxenhancer.Manifest.icon', ['size' => $size, 'v' => $v]), 'type' => 'image/png', 'sizes' => "{$size}x$size", 'purpose' => 'any'];
			}
			$icons[] = ['src' => $this->urls->linkToRoute('nxenhancer.Manifest.icon', ['size' => 512, 'maskable' => 1, 'v' => $v]), 'type' => 'image/png', 'sizes' => '512x512', 'purpose' => 'maskable'];
		} else {
			// without Imagick: the icon theming draws itself
			$icons[] = ['src' => $this->urls->linkToRoute('theming.Icon.getTouchIcon', ['app' => 'core', 'v' => $v]), 'type' => 'image/png', 'sizes' => '512x512'];
		}
		return [
			// the same id for every page of the cloud: one app, wherever it was installed from
			'id' => $root,
			'name' => $name,
			'short_name' => $name,
			'description' => $this->defaults->getSlogan(),
			'start_url' => $this->startUrl($root),
			'scope' => $root,
			'display' => $standalone ? 'standalone' : 'browser',
			'theme_color' => $color,
			'background_color' => $color,
			'icons' => $icons,
			'shortcuts' => $user === null ? [] : $this->shortcuts($user),
		];
	}

	/**
	 * The pinned apps of the person, in their order.
	 *
	 * @return list<array{name: string, url: string}>
	 */
	public function shortcuts(IUser $user): array {
		$mine = $this->settings->userValues($user->getUID());
		$pinned = $mine['rail_customized'] ? (array)$mine['rail_pinned'] : $this->audience->railDefault($user);
		$apps = [];
		foreach ($this->navigation->apps() as $app) {
			$apps[$app['id']] = $app;
		}
		$ids = array_values(array_filter($pinned, static fn ($id): bool => is_string($id) && isset($apps[$id])));
		// none of them there (nothing chosen, nothing set by the administration): the first apps, as the rail does (src/shell/apps.ts)
		if ($ids === []) {
			$ids = array_slice(array_keys($apps), 0, self::DEFAULT_PINNED);
		}
		$out = [];
		foreach ($ids as $id) {
			$out[] = ['name' => $apps[$id]['name'], 'url' => $apps[$id]['href']];
		}
		return array_slice($out, 0, self::SHORTCUTS);
	}

	/**
	 * The start page of the person as a path: the browser resolves it against the address the
	 * cloud was opened under. Nextcloud refuses a start app without a page; then the root.
	 */
	private function startUrl(string $root): string {
		try {
			return self::path($this->urls->linkToDefaultPageUrl());
		} catch (\Throwable) {
			return $root;
		}
	}

	/** The path and query of an address. */
	public static function path(string $url): string {
		$p = parse_url($url);
		return ($p['path'] ?? '/') . (isset($p['query']) ? '?' . $p['query'] : '');
	}

	public static function canDraw(): bool {
		return extension_loaded('imagick') && \Imagick::queryFormats('PNG') !== [];
	}

	/**
	 * The app icon as PNG, drawn once per look of the cloud and kept in the app's data.
	 *
	 * @param bool $maskable for the shapes of Android: the picture inside the safe circle, on a full background
	 * @throws \InvalidArgumentException for a size that is not offered
	 */
	public function icon(int $size, bool $maskable): string {
		if (!in_array($size, self::SIZES, true) || !self::canDraw()) {
			throw new \InvalidArgumentException('size');
		}
		$look = 'v' . preg_replace('/[^0-9]/', '', $this->version()) . '-';
		$name = sprintf('%s%d%s.png', $look, $size, $maskable ? 'm' : '');
		$folder = $this->folder();
		try {
			return $folder->getFile($name)->getContent();
		} catch (NotFoundException) {
		} catch (\Throwable $e) {
			// known but not readable (removed outside Nextcloud): drawn again below
			$this->logger->info('nxenhancer: app icon drawn again: ' . $e->getMessage());
		}
		$png = $this->draw($size, $maskable);
		// icons of an earlier look are no longer asked for
		foreach ($folder->getDirectoryListing() as $old) {
			if (!str_starts_with($old->getName(), $look) || $old->getName() === $name) {
				$old->delete();
			}
		}
		$folder->newFile($name, $png);
		return $png;
	}

	/**
	 * Draws the icon. A favicon is made to stand alone and keeps its own look; a logo is
	 * made for the colored header and sits on the main color, as in Nextcloud's own icons.
	 */
	private function draw(int $size, bool $maskable): string {
		[$data, $kind] = $this->source();
		try {
			return $this->drawAs($data, $kind, $size, $maskable);
		} catch (\Throwable $e) {
			// a picture that cannot be drawn safely (SvgGuard refuses it): Nextcloud's logo instead
			$this->logger->info('nxenhancer: app icon drawn from Nextcloud\'s logo: ' . $e->getMessage());
			return $this->drawAs(self::nextcloudLogo(), 'logo', $size, $maskable);
		}
	}

	private function drawAs(string $data, string $kind, int $size, bool $maskable): string {
		if ($kind === 'favicon') {
			// Android cuts the maskable icon to a circle or a squircle: keep it inside 80 %
			return self::render($data, $size, $maskable ? 0.66 : 1.0, $maskable ? '#ffffff' : null, 0.0);
		}
		return self::render($data, $size, $maskable ? 0.56 : 0.66, $this->defaults->getColorPrimary(), $maskable ? 0.0 : 0.22);
	}

	private static function nextcloudLogo(): string {
		return (string)file_get_contents(\OC::$SERVERROOT . '/core/img/logo/logo.svg');
	}

	/**
	 * The picture to draw: the uploaded favicon, else the uploaded logo, else Nextcloud's logo.
	 *
	 * @return array{0: string, 1: 'favicon'|'logo'}
	 */
	private function source(): array {
		foreach (['favicon', 'logo'] as $key) {
			try {
				// @nc-compat 34-35: theming offers no public API for its pictures
				$images = Server::get(\OCA\Theming\ImageManager::class);
				if ($images->hasImage($key)) {
					$file = $images->getImage($key);
					$data = $file->getContent();
					if ($data !== '') {
						return [$data, $key];
					}
				}
			} catch (\Throwable $e) {
				$this->logger->debug('nxenhancer: no ' . $key . ' from theming: ' . $e->getMessage());
			}
		}
		return [self::nextcloudLogo(), 'logo'];
	}

	/**
	 * @param float $scale share of the side the picture takes
	 * @param string|null $background color of the square, null for none
	 * @param float $radius corner radius as share of the side
	 */
	public static function render(string $data, int $size, float $scale, ?string $background, float $radius): string {
		$inner = max(1, (int)round($size * $scale));
		$picture = new \Imagick();
		$picture->setBackgroundColor(new \ImagickPixel('transparent'));
		if (SvgGuard::isSvg($data)) {
			// SVG: cleaned first, then given twice the wanted size, so it is drawn sharp and scaled down
			$data = self::sized(SvgGuard::clean($data), 2 * $inner);
		} else {
			$info = getimagesizefromstring($data);
			if ($info[0] * $info[1] > self::MAX_PIXELS) {
				throw new \InvalidArgumentException('too large');
			}
		}
		$picture->readImageBlob($data);
		// an .ico holds several sizes: the largest one
		$best = 0;
		$area = 0;
		foreach ($picture as $i => $frame) {
			if ($frame->getImageWidth() * $frame->getImageHeight() > $area) {
				$area = $frame->getImageWidth() * $frame->getImageHeight();
				$best = $i;
			}
		}
		$picture->setIteratorIndex($best);
		$picture = $picture->getImage();
		$picture->stripImage();
		$picture->thumbnailImage($inner, $inner, true, false);

		$canvas = new \Imagick();
		$canvas->newImage($size, $size, new \ImagickPixel($background !== null && $radius <= 0 ? $background : 'transparent'), 'png');
		if ($background !== null && $radius > 0) {
			$square = new \ImagickDraw();
			$square->setFillColor(new \ImagickPixel($background));
			$r = $size * $radius;
			$square->roundRectangle(0, 0, $size - 1, $size - 1, $r, $r);
			$canvas->drawImage($square);
		}
		$canvas->compositeImage($picture, \Imagick::COMPOSITE_OVER, intdiv($size - $picture->getImageWidth(), 2), intdiv($size - $picture->getImageHeight(), 2));
		$canvas->setImageFormat('png32');
		$png = $canvas->getImageBlob();
		$canvas->destroy();
		$picture->destroy();
		return $png;
	}

	/**
	 * Sets the size an SVG is drawn at: its longest side becomes $px, its proportions stay.
	 * Imagick does not reliably honour a density for SVG; the size in the file it always does.
	 */
	public static function sized(string $svg, int $px): string {
		$doc = new \DOMDocument();
		if (!$doc->loadXML($svg, LIBXML_NONET) || !$doc->documentElement instanceof \DOMElement) {
			throw new \InvalidArgumentException('not an SVG file');
		}
		$root = $doc->documentElement;
		$box = preg_split('/[\s,]+/', trim($root->getAttribute('viewBox')));
		$w = (float)($box[2] ?? 0);
		$h = (float)($box[3] ?? 0);
		if ($w <= 0 || $h <= 0) {
			$w = (float)$root->getAttribute('width') ?: 100.0;
			$h = (float)$root->getAttribute('height') ?: 100.0;
			$root->setAttribute('viewBox', "0 0 $w $h");
		}
		$k = $px / max($w, $h);
		$root->setAttribute('width', (string)max(1, (int)round($w * $k)));
		$root->setAttribute('height', (string)max(1, (int)round($h * $k)));
		return (string)$doc->saveXML($root);
	}

	private function folder(): ISimpleFolder {
		try {
			return $this->appData->getFolder(self::FOLDER);
		} catch (NotFoundException) {
			return $this->appData->newFolder(self::FOLDER);
		}
	}
}
