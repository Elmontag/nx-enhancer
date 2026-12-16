<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Service;

use OCA\NxEnhancer\Config\SettingsService;
use OCP\AppFramework\Utility\ITimeFactory;
use OCP\Files\IAppData;
use OCP\Files\NotFoundException;
use OCP\Files\SimpleFS\ISimpleFile;
use OCP\Files\SimpleFS\ISimpleFolder;
use OCP\IUser;

/**
 * Pictures the administration uploads as icons of shared shortcuts. They are stored in the
 * app's data folder under a random name and live exactly as long as a shortcut uses them.
 */
class ShortcutIconService {
	public const MAX_BYTES = 2097152;
	public const ID_PATTERN = '/^[a-f0-9]{32}$/';
	private const FOLDER = 'shortcut-icons';
	/** Longest side of a stored picture in pixels */
	private const SIDE = 128;
	private const MAX_PIXELS = 25000000;
	/** An uploaded file that no shortcut uses yet stays this long: the form saves right after the upload */
	private const GRACE = 3600;

	public function __construct(
		private IAppData $appData,
		private SettingsService $settings,
		private AudienceService $audience,
		private ITimeFactory $time,
	) {
	}

	/**
	 * Stores an uploaded picture: SVG cleaned, everything else drawn anew as PNG, so neither
	 * metadata nor anything hidden in the file is kept.
	 *
	 * @return string its id
	 * @throws \InvalidArgumentException when it is no picture that can be used
	 */
	public function add(string $data): string {
		if ($data === '' || strlen($data) > self::MAX_BYTES) {
			throw new \InvalidArgumentException('too large');
		}
		[$ext, $content] = getimagesizefromstring($data) === false
			? ['svg', SvgGuard::clean($data)]
			: ['png', self::redraw($data)];
		$this->prune();
		$id = bin2hex(random_bytes(16));
		$this->folder()->newFile("$id.$ext", $content);
		return $id;
	}

	/** The picture if it belongs to a shortcut this person gets, else null. */
	public function forUser(IUser $user, string $id): ?ISimpleFile {
		foreach ($this->audience->sharedShortcuts($user) as $s) {
			if ($s['image'] !== '' && $s['image'] === $id) {
				return $this->find($id);
			}
		}
		return null;
	}

	public function find(string $id): ?ISimpleFile {
		if (preg_match(self::ID_PATTERN, $id) !== 1) {
			return null;
		}
		$folder = $this->folder();
		foreach (['png', 'svg'] as $ext) {
			if ($folder->fileExists("$id.$ext")) {
				return $folder->getFile("$id.$ext");
			}
		}
		return null;
	}

	/**
	 * Deletes every picture no shortcut uses any more.
	 *
	 * @param list<string> $released ids that were in use until now: deleted at once, without the grace period
	 */
	public function prune(array $released = []): void {
		$used = $this->used();
		foreach ($this->folder()->getDirectoryListing() as $file) {
			$id = pathinfo($file->getName(), PATHINFO_FILENAME);
			if (!in_array($id, $used, true) && (in_array($id, $released, true) || $file->getMTime() < $this->time->getTime() - self::GRACE)) {
				$file->delete();
			}
		}
	}

	/** @return list<string> ids of the pictures the stored shortcuts use */
	public function used(): array {
		$ids = array_map(static fn (array $s): string => (string)($s['image'] ?? ''), (array)$this->settings->adminValue('shared_shortcuts'));
		return array_values(array_filter($ids, static fn (string $id): bool => $id !== ''));
	}

	private static function redraw(string $data): string {
		$info = getimagesizefromstring($data);
		// sizes first: a small file can unpack into gigabytes
		if ($info === false || !in_array($info[2], [IMAGETYPE_PNG, IMAGETYPE_JPEG, IMAGETYPE_GIF, IMAGETYPE_WEBP], true)
			|| $info[0] < 1 || $info[1] < 1 || $info[0] * $info[1] > self::MAX_PIXELS) {
			throw new \InvalidArgumentException('not a usable picture');
		}
		$src = @imagecreatefromstring($data);
		if ($src === false) {
			throw new \InvalidArgumentException('not a usable picture');
		}
		[$w, $h] = [imagesx($src), imagesy($src)];
		$f = min(1, self::SIDE / max($w, $h));
		[$nw, $nh] = [max(1, (int)round($w * $f)), max(1, (int)round($h * $f))];
		$dst = imagecreatetruecolor($nw, $nh);
		if ($dst === false) {
			throw new \InvalidArgumentException('not a usable picture');
		}
		imagealphablending($dst, false);
		imagesavealpha($dst, true);
		imagecopyresampled($dst, $src, 0, 0, 0, 0, $nw, $nh, $w, $h);
		ob_start();
		imagepng($dst, null, 9);
		return (string)ob_get_clean();
	}

	private function folder(): ISimpleFolder {
		try {
			return $this->appData->getFolder(self::FOLDER);
		} catch (NotFoundException) {
			return $this->appData->newFolder(self::FOLDER);
		}
	}
}
