<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Service;

/**
 * Gives the administration's own CSS precedence over the template beneath it.
 *
 * The templates double their selectors (:root:root, [data-theme-dark][data-theme-dark]) and
 * use up to two ids, so they win over Nextcloud's own styles in any order. A plain
 * ":root { --color-primary-element: … }" in an own design therefore lost against its template.
 * Every selector of the own CSS gets RAISE: three ids more, matching the same elements.
 * Declarations the template marks !important still need !important in the own CSS.
 *
 * Only top-level style rules and those inside grouping at-rules (@media, @supports, …) are
 * changed; nested rules inherit the raise from their parent, and the contents of @keyframes,
 * @font-face and the like are no selectors.
 */
final class CssPrecedence {
	/** Matches every element (no element carries this id) and counts as three ids. */
	public const RAISE = ':not(#nxe-own):not(#nxe-own):not(#nxe-own)';

	/** Comments, strings and escapes, as a pattern (flag s): text, in which nothing is a rule. */
	public const TEXT = '/\*.*?(?:\*/|\z)|"(?:[^"\\\\\r\n\f]++|\\\\(?:\r\n|.))*+(?:"|(?=[\r\n\f])|\z)|\'(?:[^\'\\\\\r\n\f]++|\\\\(?:\r\n|.))*+(?:\'|(?=[\r\n\f])|\z)|\\\\.';

	/** At-rules whose blocks hold style rules. */
	private const GROUPING = ['media', 'supports', 'container', 'layer', 'scope', 'document', '-moz-document', 'starting-style'];

	/** Pseudo-elements that may be written with one colon. */
	private const LEGACY_PSEUDO_ELEMENTS = ['before', 'after', 'first-line', 'first-letter'];

	public static function raise(string $css): string {
		$out = '';
		$prelude = '';
		$stack = [];     // per open block: 'rules', 'style' or 'skip'
		$parens = 0;
		$len = strlen($css);
		$i = 0;
		while ($i < $len) {
			$c = $css[$i];
			$skip = self::atom($css, $i);
			if ($skip > 1 || $c === '\\') {
				$prelude .= substr($css, $i, $skip);
				$i += $skip;
				continue;
			}
			if ($c === '(') {
				$parens++;
			} elseif ($c === ')') {
				$parens = max(0, $parens - 1);
			} elseif ($parens === 0 && $c === '{') {
				$context = $stack === [] ? 'rules' : $stack[array_key_last($stack)];
				$head = ltrim(self::withoutComments($prelude));
				if ($context !== 'rules') {
					$out .= $prelude . '{';
					$stack[] = $context === 'style' ? 'style' : 'skip';
				} elseif (str_starts_with($head, '@')) {
					preg_match('/^@([-\w]+)/', $head, $m);
					$out .= $prelude . '{';
					$stack[] = in_array(strtolower($m[1] ?? ''), self::GROUPING, true) ? 'rules' : 'skip';
				} else {
					$out .= self::selectors($prelude) . '{';
					$stack[] = 'style';
				}
				$prelude = '';
				$i++;
				continue;
			} elseif ($parens === 0 && ($c === '}' || $c === ';')) {
				$out .= $prelude . $c;
				$prelude = '';
				if ($c === '}') {
					array_pop($stack);
				}
				$i++;
				continue;
			}
			$prelude .= $c;
			$i++;
		}
		return $out . $prelude;
	}

	/**
	 * Length of the comment, string or escape starting at $i; 1 for any other character.
	 */
	private static function atom(string $css, int $i): int {
		$c = $css[$i];
		if ($c === '/' && ($css[$i + 1] ?? '') === '*') {
			$end = strpos($css, '*/', $i + 2);
			return ($end === false ? strlen($css) : $end + 2) - $i;
		}
		if ($c === '"' || $c === "'") {
			$j = $i + 1;
			$len = strlen($css);
			// every kind of line break ends a string, and stays outside of it
			while ($j < $len && !in_array($css[$j], [$c, "\n", "\r", "\f"], true)) {
				$j += $css[$j] === '\\' ? (substr($css, $j + 1, 2) === "\r\n" ? 3 : 2) : 1;
			}
			return min($len, $j + (($css[$j] ?? '') === $c ? 1 : 0)) - $i;
		}
		if ($c === '\\') {
			return min(2, strlen($css) - $i);
		}
		return 1;
	}

	private static function withoutComments(string $s): string {
		$out = '';
		for ($i = 0, $len = strlen($s); $i < $len;) {
			$n = self::atom($s, $i);
			if (!($n > 1 && $s[$i] === '/')) {
				$out .= substr($s, $i, $n);
			}
			$i += $n;
		}
		return $out;
	}

	/** A selector list with RAISE on each selector. */
	private static function selectors(string $prelude): string {
		$list = self::withoutComments($prelude);
		$parts = [];
		$current = '';
		$depth = 0;
		for ($i = 0, $len = strlen($list); $i < $len;) {
			$n = self::atom($list, $i);
			$c = $list[$i];
			if ($n === 1 && ($c === '(' || $c === '[')) {
				$depth++;
			} elseif ($n === 1 && ($c === ')' || $c === ']')) {
				$depth = max(0, $depth - 1);
			} elseif ($n === 1 && $c === ',' && $depth === 0) {
				$parts[] = $current;
				$current = '';
				$i++;
				continue;
			}
			$current .= substr($list, $i, $n);
			$i += $n;
		}
		$parts[] = $current;
		return implode(',', array_map(self::selector(...), $parts));
	}

	/** One selector with RAISE before its pseudo-element, or at its end. */
	private static function selector(string $selector): string {
		$body = rtrim($selector);
		if (trim($body) === '') {
			return $selector;
		}
		$depth = 0;
		for ($i = 0, $len = strlen($body); $i < $len;) {
			$n = self::atom($body, $i);
			$c = $body[$i];
			if ($n === 1 && ($c === '(' || $c === '[')) {
				$depth++;
			} elseif ($n === 1 && ($c === ')' || $c === ']')) {
				$depth = max(0, $depth - 1);
			} elseif ($n === 1 && $c === ':' && $depth === 0) {
				$isElement = ($body[$i + 1] ?? '') === ':'
					|| (preg_match('/\G:([-\w]+)(?![-\w(])/A', $body, $m, 0, $i) === 1 && in_array(strtolower($m[1]), self::LEGACY_PSEUDO_ELEMENTS, true));
				if ($isElement) {
					return substr($body, 0, $i) . self::RAISE . substr($body, $i) . substr($selector, strlen($body));
				}
			}
			$i += $n;
		}
		return $body . self::RAISE . substr($selector, strlen($body));
	}
}
