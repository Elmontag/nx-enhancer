<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Tests;

use OCA\NxEnhancer\AppInfo\Application;
use OCA\NxEnhancer\Service\CssPrecedence;
use OCA\NxEnhancer\Service\ThemeService;
use OCP\IAppConfig;
use OCP\Server;

class CssPrecedenceTest extends TestCase {
	private const R = CssPrecedence::RAISE;

	public function testEverySelectorIsRaised(): void {
		self::assertSame(':root' . self::R . ' { --color-primary-element: #123456; }', CssPrecedence::raise(':root { --color-primary-element: #123456; }'));
		self::assertSame('.a' . self::R . ', #b .c > d' . self::R . ' {color:red}', CssPrecedence::raise('.a, #b .c > d {color:red}'));
		self::assertSame('a:is(.x, .y)' . self::R . '{}', CssPrecedence::raise('a:is(.x, .y){}'), 'commas inside functions stay');
		self::assertSame('[title="a,b{"]' . self::R . '{}', CssPrecedence::raise('[title="a,b{"]{}'), 'and inside strings');
		self::assertSame('.sm\\:p-2' . self::R . '{}', CssPrecedence::raise('.sm\\:p-2{}'), 'an escaped colon is no pseudo-class');
	}

	public function testPseudoElementsStayLast(): void {
		self::assertSame('a' . self::R . '::before{}', CssPrecedence::raise('a::before{}'));
		self::assertSame('a' . self::R . ':after{}', CssPrecedence::raise('a:after{}'));
		self::assertSame('a:hover' . self::R . '{}', CssPrecedence::raise('a:hover{}'));
		self::assertSame(self::R . '::selection{}', CssPrecedence::raise('::selection{}'));
		self::assertSame('div' . self::R . '::-webkit-scrollbar-thumb:hover{}', CssPrecedence::raise('div::-webkit-scrollbar-thumb:hover{}'));
		self::assertSame('a:after-thing' . self::R . '{}', CssPrecedence::raise('a:after-thing{}'), 'only whole names count');
	}

	public function testOnlySelectorsChange(): void {
		$css = "@media (max-width: 640px) { .a { color: red } }\n"
			. "@keyframes spin { from { rotate: 0 } 50% { rotate: .5turn } }\n"
			. "@font-face { font-family: X; src: url(data:font/woff2;base64,AAAA) }\n"
			. ".n { color: blue; .m { color: green } &:hover { color: red } }\n"
			. ".c::after { content: \"} { ;\" }\n"
			. "/* .z { } */ .d { background: url(\"data:image/svg+xml;utf8,<svg/>\") }\n"
			. "@layer base;";
		$expected = "@media (max-width: 640px) { .a" . self::R . " { color: red } }\n"
			. "@keyframes spin { from { rotate: 0 } 50% { rotate: .5turn } }\n"
			. "@font-face { font-family: X; src: url(data:font/woff2;base64,AAAA) }\n"
			. ".n" . self::R . " { color: blue; .m { color: green } &:hover { color: red } }\n"
			. ".c" . self::R . "::after { content: \"} { ;\" }\n"
			. " .d" . self::R . " { background: url(\"data:image/svg+xml;utf8,<svg/>\") }\n"
			. "@layer base;";
		self::assertSame($expected, CssPrecedence::raise($css));
		self::assertSame('', CssPrecedence::raise(''));
		// broken CSS is passed on, not lost
		self::assertSame('.a' . self::R . ' { color: red', CssPrecedence::raise('.a { color: red'));
		self::assertSame('} .b' . self::R . ' {}', CssPrecedence::raise('} .b {}'));
	}

	public function testOwnDesignAndSupplementComeRaisedAfterTheTemplate(): void {
		$c = Server::get(IAppConfig::class);
		$c->setValueArray(Application::APP_ID, 'theme_own', [['id' => 'own-prec0000001', 'name' => 'P', 'base' => 'schmiede', 'css' => ':root { --own-p: 1 }']], true);
		$c->setValueString(Application::APP_ID, 'theme_template', 'own-prec0000001');
		$c->setValueString(Application::APP_ID, 'theme_custom_css', '.s { --sup-p: 1 }', true);
		$c->clearCache();
		$css = Server::get(ThemeService::class)->css();
		self::assertTrue(str_contains($css, ':root:root'), 'the template is served as it is');
		self::assertTrue(!str_contains(explode('/* Own design', $css)[0], self::R), 'and not raised');
		self::assertTrue(str_contains($css, ':root' . self::R . ' { --own-p: 1 }'), 'own design raised');
		self::assertTrue(str_contains($css, '.s' . self::R . ' { --sup-p: 1 }'), 'supplement raised');
	}

	public function testTemplatesNeverOutweighTheRaise(): void {
		// RAISE adds three ids; a template selector with three or more would win again
		foreach (Server::get(ThemeService::class)->templates() as $t) {
			$css = preg_replace('~/\*.*?\*/~s', '', (string)file_get_contents(__DIR__ . '/../../themes/' . $t['file'])) ?? '';
			preg_match_all('~(?:^|[{};])\s*([^{};@]+)\{~', $css, $m);
			foreach ($m[1] as $list) {
				foreach (explode(',', preg_replace('~\([^)]*\)~', '', $list) ?? '') as $selector) {
					self::assertTrue(preg_match_all('~#[A-Za-z_-][\w-]*~', $selector) <= 2, $t['id'] . ': ' . trim($selector));
				}
			}
		}
	}
}
