<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Tests;

use OCA\NxEnhancer\Service\PageMarks;

class PageMarksTest extends TestCase {
	public function testMetaQuestionsBecomeAttributes(): void {
		foreach ([
			'html:has(meta[name="nxenhancer-shell"][content~="rail"]) #header' => 'html:not(meta)[data-nxe][data-nxe~="rail"] #header',
			'html:has(meta[name=nxenhancer-shell]) a' => 'html:not(meta)[data-nxe] a',
			'html:has(> head > meta[name="theme-bg"][content="none"]) body' => 'html:not(head meta)[data-nxe-bg][data-nxe-bg="none"] body',
			'html:not(:has(> head > meta[name="theme-bg"])):has(meta[name="nxenhancer-shell"][content~="rail"]) p' => 'html:not(:not(head meta)[data-nxe-bg]):not(meta)[data-nxe][data-nxe~="rail"] p',
			'.vs__selected-options:has(.vs__selected) :is(.a, .b)::placeholder' => '.vs__selected-options :is(.vs__selected ~ *, .vs__selected ~ * *):is(.a, .b)::placeholder',
			'.vs__selected-options:has(.vs__selected) .label' => '.vs__selected-options :is(.vs__selected ~ *, .vs__selected ~ * *).label',
			// everything else stays
			'html:has(meta[name="color-scheme"]) a' => 'html:has(meta[name="color-scheme"]) a',
			'body:has(#app-dashboard) a' => 'body:has(#app-dashboard) a',
		] as $from => $to) {
			self::assertSame($to . ' {}', PageMarks::fast($from . ' {}'));
		}
	}

	public function testNoDesignOfOursAsksTheHead(): void {
		foreach (glob(__DIR__ . '/../../themes/{,rules/}*.css', GLOB_BRACE) ?: [] as $file) {
			self::assertTrue(preg_match('/:has\([^)]*meta\[/', PageMarks::fast((string)file_get_contents($file))) !== 1, basename($file));
		}
	}
}
