import { describe, expect, it } from 'vitest'
import { appOf, cssUrl, isExternal, safeUrl } from '@/shared/url'

describe('safeUrl', () => {
	it('accepts same-origin and relative URLs', () => {
		expect(safeUrl('/index.php/apps/files/')).toBe('https://cloud.example/index.php/apps/files/')
		expect(safeUrl('https://cloud.example/x')).toBe('https://cloud.example/x')
	})
	it.each(['javascript:alert(1)', 'JaVaScRiPt:alert(1)', ' javascript:alert(1)', 'data:text/html,<script>', 'vbscript:x', 'file:///etc/passwd', 'blob:https://cloud.example/x'])('rejects %s', (u) => {
		expect(safeUrl(u, false)).toBeNull()
	})
	it('rejects other origins unless allowed', () => {
		expect(safeUrl('https://evil.example/')).toBeNull()
		expect(safeUrl('//evil.example/')).toBeNull()
		expect(safeUrl('https://evil.example/', false)).toBe('https://evil.example/')
	})
	it('rejects non-strings and blanks', () => {
		for (const v of [null, undefined, 1, {}, [], '', '   ']) {
			expect(safeUrl(v)).toBeNull()
		}
	})
})

describe('cssUrl', () => {
	it('cannot break out of url()', () => {
		const v = cssUrl('/img/a") ; background:red; x("')!
		expect(v.startsWith('url("')).toBe(true)
		expect(v.slice(5, -2)).not.toMatch(/["'()\\\s]/)
	})
	it('drops foreign and script URLs', () => {
		expect(cssUrl('https://evil.example/a.svg')).toBeNull()
		expect(cssUrl('javascript:x')).toBeNull()
	})
})

describe('appOf / isExternal', () => {
	it('reads the app id from paths', () => {
		expect(appOf('/index.php/apps/music/#/albums')).toBe('music')
		expect(appOf('/apps/files_sharing/x')).toBe('files_sharing')
		expect(appOf('/settings/user')).toBeNull()
	})
	it('knows external links', () => {
		expect(isExternal('https://other.example/')).toBe(true)
		expect(isExternal('/apps/files/')).toBe(false)
	})
})
