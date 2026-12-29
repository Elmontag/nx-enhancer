<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Service;

/**
 * Rules shipped with the app for own designs that hold only their values.
 *
 * A design made with the NX Enhancer designer names the parts it needs in one line:
 * "nxe-rules: base clear open" inside a comment. The rules are put in its place, so they are
 * kept up to date with the app instead of living as an old copy in every design. Designs that
 * bring all rules themselves have no such line and stay as they are.
 *
 * Only the names in PARTS lead to a file; anything else in the line is ignored.
 */
final class DesignRules {
	/** Order matters: later parts refine earlier ones. */
	private const PARTS = ['base', 'liquid', 'clear', 'open', 'edge', 'knot', 'bar', 'cards', 'sheet', 'head', 'page', 'band', 'events', 'bold'];
	/** The line as a comment of its own: the same words inside a string or another comment are text. */
	private const LINE = '~/\*[ \t]*nxe-rules:([a-z \t]{1,100})\*/|(?:' . CssPrecedence::TEXT . ')(*SKIP)(*FAIL)~s';

	/**
	 * The parts a design asks for, in their fixed order; empty when it has no such line.
	 *
	 * @return list<string>
	 */
	public static function parts(string $css): array {
		if (preg_match(self::LINE, $css, $m) !== 1) {
			return [];
		}
		return array_values(array_intersect(self::PARTS, preg_split('/\s+/', trim($m[1])) ?: []));
	}

	/**
	 * Puts the rules in place of the line; every further line of this kind stays a comment.
	 *
	 * @param string $dir folder of the rules
	 */
	public static function fill(string $css, string $dir): string {
		$parts = self::parts($css);
		if ($parts === []) {
			return $css;
		}
		$rules = implode("\n", array_map(static fn (string $p): string => (string)@file_get_contents("$dir/$p.css"), $parts));
		// a callback, so nothing in the rules is read as a reference like $1
		return preg_replace_callback(self::LINE, static fn (): string => $rules, $css, 1) ?? $css;
	}

	/** Changes with the rules a design uses; '' when it uses none. */
	public static function hash(string $css, string $dir): string {
		return implode('', array_map(static fn (string $p): string => (string)@hash_file('xxh3', "$dir/$p.css"), self::parts($css)));
	}
}
