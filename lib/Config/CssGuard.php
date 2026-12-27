<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Config;

/**
 * Custom CSS stays a stylesheet of this instance: no imports, no resources from other
 * servers (they would see every visitor), no legacy script hooks, and no sequence that
 * could end a surrounding <style> element.
 *
 * The check reads the CSS the way a browser does – token by token, with comments, strings
 * and escapes resolved – because patterns on the raw text can be hidden from
 * (u\rl(…), @\import, comment marks inside strings, …).
 */
final class CssGuard {
	/** One escape: up to six hex digits plus one space, or any other single character. */
	private const ESC = '\\\\(?:[0-9a-fA-F]{1,6}(?:\r\n|[ \t\r\n\f])?|[^0-9a-fA-F\r\n\f])';
	private const TOKENS = '~
		(?<comment>/\*.*?(?:\*/|\z))
		|(?<string>"(?:[^"\\\\\r\n\f]++|\\\\(?:\r\n|.))*+(?:"|(?=[\r\n\f])|\z)|\'(?:[^\'\\\\\r\n\f]++|\\\\(?:\r\n|.))*+(?:\'|(?=[\r\n\f])|\z))
		|(?<word>[@\#]?(?:[-\w\x80-\xff]++|' . self::ESC . ')++)
		|(?<space>[ \t\r\n\f]++)
		|(?<other>.)
	~sxA';

	/** Properties whose strings are shown as text – outside of functions; content: image-set("…") loads. */
	private const TEXT_PROPERTIES = ['content', 'quotes'];

	/** @return string|null what is wrong, null if the CSS is fine */
	public static function problem(string $css): ?string {
		if (preg_match('/<\/?\s*style|<\/?\s*script/i', $css) === 1) {
			return 'HTML tags are not allowed';
		}
		$pos = 0;
		$len = strlen($css);
		$depth = 0;         // inside functions
		$brackets = 0;      // inside [attribute="…"] selectors
		$property = '';     // property of the current declaration
		$word = '';         // last word, directly before the current token
		while ($pos < $len) {
			if (preg_match(self::TOKENS, $css, $m, PREG_UNMATCHED_AS_NULL, $pos) !== 1) {
				return 'the CSS could not be read';
			}
			$pos += strlen($m[0]);
			// what is left open would swallow the CSS that follows in the same file
			if (($m['comment'] !== null && (strlen($m[0]) < 4 || !str_ends_with($m[0], '*/'))) || ($m['string'] !== null && $pos === $len && (strlen($m[0]) < 2 || $m[0][-1] !== $m[0][0]))) {
				return 'the CSS ends inside a comment or a text';
			}
			if ($m['comment'] !== null || $m['space'] !== null) {
				// "url (" is not a function, but being strict here costs nothing
				continue;
			}
			if ($m['string'] !== null) {
				$isText = $brackets > 0 || ($depth === 0 && in_array($property, self::TEXT_PROPERTIES, true));
				if (!$isText && !self::isLocal(self::unescape(substr($m['string'], 1)))) {
					return 'resources from other servers are not allowed';
				}
				$word = '';
				continue;
			}
			if ($m['word'] !== null) {
				$word = strtolower(self::unescape($m['word']));
				if ($word === '@import') {
					return '@import is not allowed';
				}
				if ($word === '-moz-binding' || $word === 'behavior') {
					// as property names; "scroll-behavior" is one word of its own
					if (preg_match('~\G(?:\s|/\*.*?\*/)*:~sA', $css, $x, 0, $pos) === 1) {
						return 'script hooks are not allowed';
					}
				}
				continue;
			}
			switch ($m['other']) {
				case '(':
					if ($word === 'expression') {
						return 'script hooks are not allowed';
					}
					// unquoted url(…): everything up to the closing bracket is the address
					if ($word === 'url' && preg_match('~\G[ \t\r\n\f]*+(?!["\'])((?:[^)\\\\]++|\\\\.)*+)(?:\)|\z)~sA', $css, $u, 0, $pos) === 1) {
						$pos += strlen($u[0]);
						if (!str_ends_with($u[0], ')')) {
							return 'the CSS ends inside url()';
						}
						if (!self::isLocal(self::unescape($u[1]))) {
							return 'only relative URLs and data: images or fonts are allowed in url()';
						}
						break;
					}
					$depth++;
					break;
				case ')':
					$depth = max(0, $depth - 1);
					break;
				case '[':
					$brackets++;
					break;
				case ']':
					$brackets = max(0, $brackets - 1);
					break;
				case ':':
					if ($property === '') {
						$property = $word;
					}
					break;
				case ';':
				case '{':
				case '}':
					$property = '';
					$brackets = 0;
					$depth = 0;
					break;
			}
			$word = '';
		}
		return null;
	}

	/** Address of this instance, or a data: image or font. */
	private static function isLocal(string $url): bool {
		// browsers drop tabs and line breaks inside, control characters and spaces around an address
		$url = ltrim(str_replace(["\t", "\r", "\n"], '', $url), "\x00..\x20");
		if (preg_match('~^[/\\\\]{2}~', $url) === 1) {
			return false;
		}
		if (preg_match('~^([a-z][a-z0-9+.-]*):~i', $url) === 1) {
			return preg_match('~^data:(image|font)/~i', $url) === 1;
		}
		return true;
	}

	private static function unescape(string $s): string {
		if (!str_contains($s, '\\')) {
			return $s;
		}
		// an escaped line break continues the string
		$s = preg_replace('/\\\\(?:\r\n|[\r\n\f])/', '', $s) ?? '';
		return preg_replace_callback('/' . self::ESC . '/s', static function (array $m): string {
			$hex = rtrim(substr($m[0], 1));
			if ($hex !== '' && ctype_xdigit($hex)) {
				$code = (int)hexdec($hex);
				return $code === 0 || $code > 0x10FFFF || ($code >= 0xD800 && $code <= 0xDFFF) ? "\u{FFFD}" : (string)mb_chr($code, 'UTF-8');
			}
			return substr($m[0], 1);
		}, $s) ?? '';
	}
}
