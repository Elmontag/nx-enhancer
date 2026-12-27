<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Service;

use OCP\Util;

/**
 * What the styles have to know about the page: active features, background and edge.
 *
 * Every mark is written twice, by Nextcloud's own API for the head:
 *  - as a meta element, which scripts and existing designs read;
 *  - as an attribute of the page. A second html tag in the head is defined by the HTML standard
 *    ("in head" → "in body" insertion mode): its attributes are added to the html element that is
 *    already there, before anything is painted. No element is created.
 *
 * Styles ask the attribute. The same question to the meta element, html:has(meta[…]), makes the
 * browser look through the page again on every change of it: 1.5 s of style work while Files
 * loads on a small computer. fast() rewrites it, so designs written that way profit as well.
 */
final class PageMarks {
	/** meta name => attribute; src/shared/marks.ts has the same list */
	public const MARKS = ['nxenhancer-shell' => 'data-nxe', 'theme-bg' => 'data-nxe-bg', 'theme-edge' => 'data-nxe-edge'];

	private const SELECTED = '.vs__selected-options:has(.vs__selected) ';
	private const SELECTED_FAST = '.vs__selected-options :is(.vs__selected ~ *, .vs__selected ~ * *)';

	public static function add(string $name, string $content): void {
		Util::addHeader('meta', ['name' => $name, 'content' => $content]);
		Util::addHeader('html', [self::MARKS[$name] => $content]);
	}

	/**
	 * Turns :has(meta[name="…"][content…]) into the attribute, with the same specificity:
	 * :not(meta) and :not(head meta) match every page and count like the elements they replace.
	 *
	 * SELECTED is one more question of that kind in our templates, and just as expensive: "a select
	 * field that has something selected" is asked for every placeholder of the page. The selected
	 * items stand before the search field, so "comes after a selected item" says the same.
	 */
	public static function fast(string $css): string {
		$names = implode('|', array_map('preg_quote', array_keys(self::MARKS)));
		$css = str_replace(self::SELECTED, self::SELECTED_FAST, $css);
		// never inside strings and comments, and only with both quotes or none: a quote that
		// disappears would turn text into rules after CssGuard has read them as text
		return preg_replace_callback(
			'~(?:' . CssPrecedence::TEXT . ')(*SKIP)(*FAIL)|:has\(\s*(>\s*head\s*>\s*)?meta\[name=(?:(["\'])(' . $names . ')\2|(' . $names . '))\]((?:\[content[\~|^$*]?=(?:"[^"\]]*"|\'[^\'\]]*\'|[\w-]+)\])*)\s*\)~s',
			static fn (array $m): string => ($m[1] === '' ? ':not(meta)' : ':not(head meta)')
				. '[' . self::MARKS[$m[3] . $m[4]] . ']' . str_replace('[content', '[' . self::MARKS[$m[3] . $m[4]], $m[5]),
			$css,
		) ?? $css;
	}
}
