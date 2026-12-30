<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Tests;

use OCA\NxEnhancer\Service\DesignRules;

class DesignRulesTest extends TestCase {
	private const DIR = __DIR__ . '/../../themes/rules';

	public function testOnlyKnownPartsInTheirOrder(): void {
		self::assertSame(['base', 'open'], DesignRules::parts("a {}\n/* nxe-rules: open base */"));
		self::assertSame(['base'], DesignRules::parts('/* nxe-rules: base secret */'));
		self::assertSame([], DesignRules::parts('/* nxe-rules: ../../config/config */'));
		self::assertSame([], DesignRules::parts('a { content: "nxe-rules: base" }'));
	}

	public function testRulesStandInPlaceOfTheLine(): void {
		foreach (['base', 'liquid', 'clear', 'open', 'edge', 'knot', 'bar', 'cards', 'sheet', 'head', 'page', 'band', 'events', 'bold'] as $part) {
			self::assertTrue(is_file(self::DIR . "/$part.css"), "$part is shipped");
		}
		$css = DesignRules::fill(":root { --nxs-gap: 0px; }\n/* nxe-rules: base open */\n.last { color: red }", self::DIR);
		$base = trim((string)file_get_contents(self::DIR . '/base.css'));
		self::assertTrue(str_contains($css, $base), 'unchanged, also where the rules hold $ or \\');
		self::assertTrue(strpos($css, '--nxs-gap') < strpos($css, $base) && strpos($css, $base) < strpos($css, '.last'));
	}

	public function testDesignsWithoutTheLineStayAsTheyAre(): void {
		$css = '/* my design */ a { color: red }';
		self::assertSame($css, DesignRules::fill($css, self::DIR));
		self::assertSame('', DesignRules::hash($css, self::DIR));
		self::assertTrue(DesignRules::hash('/* nxe-rules: base */', self::DIR) !== '');
	}
}
