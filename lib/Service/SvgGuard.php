<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Service;

/**
 * Cleans SVG files uploaded as icons. Only drawing elements and attributes that cannot load
 * or run anything survive; a file that needs more than that is refused with a reason.
 * (The file is also only ever served with a policy that forbids everything, see
 * ShortcutIconController.)
 */
final class SvgGuard {
	public const MAX_BYTES = 262144;
	private const MAX_ELEMENTS = 5000;
	private const SVG = 'http://www.w3.org/2000/svg';
	private const ELEMENTS = [
		'svg', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'defs', 'style',
		'linearGradient', 'radialGradient', 'stop', 'clipPath', 'mask', 'title', 'desc',
	];
	/** Left out without a word: they do not draw anything */
	private const IGNORED = ['metadata'];
	private const ATTRIBUTES = [
		'id', 'class', 'style', 'd', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'fx', 'fy', 'fr', 'points',
		'width', 'height', 'viewBox', 'preserveAspectRatio', 'transform', 'version', 'offset', 'pathLength',
		'fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap', 'stroke-linejoin',
		'stroke-miterlimit', 'stroke-dasharray', 'stroke-dashoffset', 'opacity', 'color', 'clip-path', 'clip-rule', 'mask',
		'display', 'visibility', 'paint-order', 'vector-effect', 'stop-color', 'stop-opacity', 'gradientUnits', 'gradientTransform',
		'spreadMethod', 'clipPathUnits', 'maskUnits', 'maskContentUnits',
	];

	/**
	 * Whether a file is to be treated as SVG. PHP 8.5 recognises SVG in getimagesize() (type 21)
	 * when it states its size; earlier versions, and SVG without width and height, give false.
	 * Anything that is no known raster picture goes to clean(), which refuses what is not SVG.
	 */
	public static function isSvg(string $data): bool {
		$info = getimagesizefromstring($data);
		return $info === false || ($info['mime'] ?? '') === 'image/svg+xml';
	}

	/**
	 * @return string the cleaned file
	 * @throws \InvalidArgumentException when the file is no usable SVG icon
	 */
	public static function clean(string $svg): string {
		if (strlen($svg) > self::MAX_BYTES) {
			throw new \InvalidArgumentException('too large');
		}
		// no document types: they define entities, which expand without limit
		if (!mb_check_encoding($svg, 'UTF-8') || preg_match('/<!(DOCTYPE|ENTITY)/i', self::withoutPlainDoctype($svg)) === 1) {
			throw new \InvalidArgumentException('not a plain SVG file');
		}
		$doc = new \DOMDocument();
		$before = libxml_use_internal_errors(true);
		try {
			$ok = $doc->loadXML(self::withoutPlainDoctype($svg), LIBXML_NONET | LIBXML_NOBLANKS | LIBXML_NOCDATA);
		} finally {
			libxml_clear_errors();
			libxml_use_internal_errors($before);
		}
		$root = $doc->documentElement;
		if (!$ok || $root === null || $root->localName !== 'svg' || $root->namespaceURI !== self::SVG) {
			throw new \InvalidArgumentException('not an SVG file');
		}
		// built anew from what is allowed: nothing unknown can slip through
		$out = new \DOMDocument('1.0', 'UTF-8');
		$count = 0;
		$out->appendChild(self::copy($root, $out, $count));
		return (string)$out->saveXML($out->documentElement);
	}

	/** The doctype older drawing programs write has no entities and is harmless. */
	private static function withoutPlainDoctype(string $svg): string {
		return (string)preg_replace('/<!DOCTYPE\s+svg(\s+PUBLIC\s+"[^"<>\[\]]*"\s+"[^"<>\[\]]*")?\s*>/i', '', $svg, 1);
	}

	private static function copy(\DOMElement $from, \DOMDocument $out, int &$count): \DOMElement {
		if (++$count > self::MAX_ELEMENTS) {
			throw new \InvalidArgumentException('too many elements');
		}
		$to = $out->createElementNS(self::SVG, (string)$from->localName);
		foreach ($from->attributes as $a) {
			/** @var \DOMAttr $a */
			if ($a->namespaceURI !== null || !in_array($a->name, self::ATTRIBUTES, true)) {
				continue;
			}
			self::checkValue($a->value);
			$to->setAttribute($a->name, $a->value);
		}
		foreach ($from->childNodes as $child) {
			if ($child instanceof \DOMText) {
				if (in_array($from->localName, ['style', 'title', 'desc'], true)) {
					if ($from->localName === 'style') {
						self::checkValue($child->data);
					}
					$to->appendChild($out->createTextNode($child->data));
				}
				continue;
			}
			// elements of drawing programs (other namespaces) only describe the editor
			if (!$child instanceof \DOMElement || $child->namespaceURI !== self::SVG || in_array($child->localName, self::IGNORED, true)) {
				continue;
			}
			if (!in_array($child->localName, self::ELEMENTS, true)) {
				throw new \InvalidArgumentException('contains <' . substr((string)$child->localName, 0, 30) . '>');
			}
			$to->appendChild(self::copy($child, $out, $count));
		}
		return $to;
	}

	/** Styles may only refer to parts of the same file: url(#id). */
	private static function checkValue(string $v): void {
		$rest = (string)preg_replace('/url\(\s*(["\']?)#[\w.:-]+\1\s*\)/i', '', $v);
		if (preg_match('/url\s*\(|image\s*\(|image-set|@import|expression|javascript:|\\\\|</i', $rest) === 1) {
			throw new \InvalidArgumentException('refers to something outside the file');
		}
	}
}
