<?php

declare(strict_types=1);

namespace OCA\NxEnhancer\Tests;

use OCA\NxEnhancer\Config\CssGuard;
use OCA\NxEnhancer\Service\CssPrecedence;
use OCA\NxEnhancer\Service\DesignRules;
use OCA\NxEnhancer\Service\PageMarks;
use OCA\NxEnhancer\Config\InvalidSettingException;
use OCA\NxEnhancer\Config\Schema;
use OCA\NxEnhancer\Config\Scope;
use OCA\NxEnhancer\Config\Validator;
use OCA\NxEnhancer\Settings\AdminSettings;
use OCA\NxEnhancer\Settings\DesignSettings;
use OCP\Server;

class ValidatorTest extends TestCase {
	private function v(string $key, mixed $value): mixed {
		return Server::get(Validator::class)->validate(Schema::get($key), $value);
	}

	public function testTypesAreStrict(): void {
		self::assertSame(true, $this->v('feature_rail', true));
		self::assertThrows(InvalidSettingException::class, fn () => $this->v('feature_rail', 'true'));
		self::assertThrows(InvalidSettingException::class, fn () => $this->v('feature_rail', 1));
		self::assertThrows(InvalidSettingException::class, fn () => $this->v('rail_max_pinned', '12'));
		self::assertThrows(InvalidSettingException::class, fn () => $this->v('enabled_groups', 'admin'));
	}

	public function testRanges(): void {
		self::assertSame(3, $this->v('rail_max_pinned', 3));
		self::assertThrows(InvalidSettingException::class, fn () => $this->v('rail_max_pinned', 2));
		self::assertThrows(InvalidSettingException::class, fn () => $this->v('rail_max_pinned', 31));
	}

	public function testListsAreCleanedAndChecked(): void {
		self::assertSame(['files', 'mail'], $this->v('rail_default_pinned', ['files', 'mail', 'files']));
		self::assertThrows(InvalidSettingException::class, fn () => $this->v('rail_default_pinned', ['../etc']));
		self::assertThrows(InvalidSettingException::class, fn () => $this->v('rail_default_pinned', ['<script>']));
		self::assertThrows(InvalidSettingException::class, fn () => $this->v('rail_default_pinned', array_map(fn ($i) => "app$i", range(1, 31))));
		self::assertThrows(InvalidSettingException::class, fn () => $this->v('locked_keys', ['feature_rail']), 'only presets can be locked');
		self::assertThrows(InvalidSettingException::class, fn () => $this->v('rail_default_pinned', [['nested']]));
	}

	public function testMaps(): void {
		self::assertSame(['nxenhancer-today' => 'l'], $this->v('dashboard_sizes', ['nxenhancer-today' => 'l']));
		self::assertThrows(InvalidSettingException::class, fn () => $this->v('dashboard_sizes', ['nxenhancer-today' => 'xl']));
		self::assertThrows(InvalidSettingException::class, fn () => $this->v('dashboard_sizes', ['bad key!' => 's']));
	}

	public function testStrings(): void {
		self::assertSame('', $this->v('theme_template', ''));
		self::assertThrows(InvalidSettingException::class, fn () => $this->v('theme_template', 'unknown'), 'unknown template');
		self::assertThrows(InvalidSettingException::class, fn () => $this->v('theme_template', '../../etc/passwd'));
		self::assertThrows(InvalidSettingException::class, fn () => $this->v('theme_custom_css', "a\0b"));
		self::assertThrows(InvalidSettingException::class, fn () => $this->v('theme_custom_css', "\xff\xfe"));
		self::assertThrows(InvalidSettingException::class, fn () => $this->v('theme_custom_css', str_repeat('a', 2 * 1024 * 1024 + 1)));
	}

	public function testWidgetStateOfThePersonIsChecked(): void {
		self::assertSame('task', $this->v('capture_kind', 'task'));
		self::assertThrows(InvalidSettingException::class, fn () => $this->v('capture_kind', 'script'));
		self::assertSame(12, $this->v('capture_board', 12));
		self::assertThrows(InvalidSettingException::class, fn () => $this->v('capture_board', -1));
		self::assertSame([['k' => 'form:abc', 'at' => 1700000000000]], $this->v('inbox_hidden', [['k' => 'form:abc', 'at' => 1700000000000]]));
		self::assertThrows(InvalidSettingException::class, fn () => $this->v('inbox_hidden', [['k' => 'a', 'at' => 1], ['k' => 'a', 'at' => 2]]), 'duplicate key');
		self::assertThrows(InvalidSettingException::class, fn () => $this->v('inbox_hidden', [['k' => 'a', 'at' => -1]]));
		self::assertThrows(InvalidSettingException::class, fn () => $this->v('inbox_hidden', [['k' => 'a', 'html' => '<b>']]));
		self::assertSame(1700000000000, $this->v('inbox_seen', 1700000000000));
		self::assertThrows(InvalidSettingException::class, fn () => $this->v('inbox_seen', '1'));
		$focus = [['until' => 1700000000000, 'prev' => 'away', 'msg' => 'Focusing until 15:00']];
		self::assertSame($focus, $this->v('focus', $focus));
		self::assertSame([], $this->v('focus', []));
		self::assertThrows(InvalidSettingException::class, fn () => $this->v('focus', [['until' => 1, 'prev' => 'hacked']]));
		self::assertThrows(InvalidSettingException::class, fn () => $this->v('focus', [$focus[0], $focus[0]]), 'one focus hour at most');
	}

	public function testCustomCssIsKeptLocal(): void {
		$ok = [
			':root { --theme-primary: #123456; }',
			'.x::before { content: "\\2192"; }',
			'.y { background: url(data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=); }',
			'.z { background: url("/apps/theming/image/background"); }',
			'/* https://example.org is only a comment */ .a { color: red }',
			'a[href^="https://"]::after { content: "https://"; }',
			'html { scroll-behavior: smooth }',
			'.g { grid-template-areas: "a b" "c d"; }',
			'.b { background: image-set("a.png" 1x, "/b.png" 2x) }',
			'.sm\\:flex { display: flex }',
		];
		foreach ($ok as $css) {
			self::assertSame(null, CssGuard::problem($css), $css);
		}
		$bad = [
			'@import url(https://evil.example/x.css);',
			'@IMPORT "x.css";',
			'.a { background: url(https://evil.example/t.gif) }',
			'.a { background: url( "//evil.example/t.gif" ) }',
			'.a { background: url(javascript:alert(1)) }',
			'.a { background: url(data:text/html,<b>) }',
			'.a { width: expression(alert(1)) }',
			'.a { -moz-binding: url(x.xml#y) }',
			'</style><script>alert(1)</script>',
			'.a { background: \\75 rl(https://evil.example/) }',
			'@\\69 mport "x";',
			'.a { background-image: image-set("https://evil.example/a.png" 1x) }',
			// hidden from checks on the raw text
			'.a { background: url("/\\/evil.example/x") }',
			'.a { background: u\\rl(https://evil.example/x) }',
			'@\\import "https://evil.example/x.css";',
			'.a { content: "/*" } @import "x.css"; .b { content: "*/" }',
			'/* content:" */ .a { background: \\75 rl(https://evil.example/x) } /* " */',
			'.a { background: image-set("a.png" 1x, "https://evil.example/x" 2x) }',
			'.a { background: -webkit-image-set("https://evil.example/x" 1x) }',
			':root { --x: "https://evil.example/x" } .a { background: image-set(var(--x) 1x) }',
			'.a { content: image-set("https://evil.example/x" 1x) }',
			".a { background: url('\\\n//evil.example/x') }",
			".a { background: url(\"ht\ttps://evil.example/x\") }",
			'.a { behavior : url(x.htc) }',
		];
		foreach ($bad as $css) {
			self::assertTrue(CssGuard::problem($css) !== null, 'should be rejected: ' . $css);
		}
	}

	public function testRewritingNeverTurnsTextIntoRules(): void {
		$evil = '} a{background:url(https://evil.example/x.png)} b{content:';
		$tricks = [
			'x{content:"/* nxe-rules: base */' . $evil . '"}',
			'x{content:"a:has(meta[name="nxenhancer-shell]) "' . $evil . '"}',
			"x{content:\"a:has(\n meta[name=\"nxenhancer-shell\"]) \"" . $evil . '"}',
			"x\"\f\"/*\" y/* */ z{content:\"" . $evil . '"}',
			"x\"\r\"/*\" y/* */ z{content:\"" . $evil . '"}',
		];
		$rules = dirname(__DIR__, 2) . '/themes/rules';
		foreach ($tricks as $css) {
			// harmless as sent, so it has to stay harmless as served
			self::assertSame(null, CssGuard::problem($css), $css);
			self::assertSame(null, CssGuard::problem(PageMarks::fast(CssPrecedence::raise(DesignRules::fill($css, $rules)))), 'served: ' . $css);
		}
		foreach (['a{} /* open', 'a{content:"open', 'a{background:url(open'] as $css) {
			self::assertTrue(CssGuard::problem($css) !== null, 'left open: ' . $css);
		}
		self::assertThrows(InvalidSettingException::class, fn () => $this->v('theme_own', [['id' => "own-abcdef\n", 'name' => 'X', 'base' => '', 'css' => '']]));
	}

	public function testBundledTemplatesPassTheSameCheck(): void {
		foreach (glob(dirname(__DIR__, 2) . '/themes/*.css') as $file) {
			self::assertSame(null, CssGuard::problem((string)file_get_contents($file)), basename($file));
		}
		$large = '.a { background: url("data:image/svg+xml,' . str_repeat('%3Cg', 400000) . '") }';
		self::assertSame(null, CssGuard::problem($large), 'large data: images');
	}

	public function testEveryPresetCanBeLocked(): void {
		$presets = array_map(static fn ($s) => $s->key, Schema::byScope(Scope::PRESET));
		sort($presets);
		$lockable = Schema::presetKeys();
		sort($lockable);
		self::assertSame($presets, $lockable);
		self::assertSame($presets, $this->v('locked_keys', $presets));
	}

	public function testDelegatedAdminsCannotBypassTheValidation(): void {
		foreach ([AdminSettings::class, DesignSettings::class] as $class) {
			self::assertSame([], Server::get($class)->getAuthorizedAppConfig(), $class);
		}
	}
}
