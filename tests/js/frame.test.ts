/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * The content frame as containing block for fixed elements (issue #5), checked on the
 * compiled shell styles: where the rule applies, what it must not turn into, and that
 * nothing that has to cover the window ends up inside the frame.
 */

import type { Rule } from 'postcss'

import { resolve } from 'node:path'
import postcss from 'postcss'
import { compile } from 'sass'
import { describe, expect, it } from 'vitest'

const css = compile(resolve(__dirname, '../../src/shell/styles/index.scss')).css
const rules: Rule[] = []
postcss.parse(css).walkRules((r) => { rules.push(r) })

/** rules (with their media query, if any) that set a property */
function setting(prop: string) {
	return rules.flatMap((r) => r.nodes
		.filter((n) => n.type === 'decl' && n.prop === prop)
		.map((d) => ({ selector: r.selector, value: (d as { value: string }).value, media: r.parent?.type === 'atrule' ? (r.parent as { params: string }).params : '' })))
}
const FRAME = /> :is\(#content, ?#content-vue\)/

describe('content frame', () => {
	it('is the containing block for fixed elements, by layout containment only', () => {
		const contain = setting('contain')
		expect(contain).toEqual([expect.objectContaining({ value: 'layout' })])
		expect(contain[0]!.media, 'on every screen size, phones included').toBe('')
	})

	it('only the frame itself, only while the rail is on and only on pages with the rail', () => {
		const { selector } = setting('contain')[0]!
		// one selector per page body, each needs the rail flag of the server's meta element
		for (const s of selector.split(/,\s*(?![^()]*\))/)) {
			expect(s).toMatch(/^html:has\(meta\[name=["']?nxenhancer-shell["']?\]\[content~=["']?rail["']?\]\)/)
			expect(s).toMatch(FRAME)
		}
		// not on public pages or the login page, where there is no rail
		expect(selector).not.toMatch(/#body-public|#body-login/)
	})

	it('never paint, size or strict containment: they would clip menus or collapse the frame', () => {
		for (const { value } of setting('contain')) {
			expect(value).not.toMatch(/paint|size|strict|content/)
		}
		// clipping by overflow would hide menus that reach out of the frame as well
		const clipped = rules.filter((r) => FRAME.test(r.selector) && !/ :is\(#content/.test(r.selector.replace(FRAME, '')))
			.flatMap((r) => r.nodes.filter((n) => n.type === 'decl' && /^overflow/.test(n.prop)))
		expect(clipped).toEqual([])
	})

	it('the frame keeps its margins, so it still leaves the rail free', () => {
		const frame = rules.filter((r) => FRAME.test(r.selector) && r.nodes.some((n) => n.type === 'decl' && n.prop === 'contain'))
		expect(frame).toHaveLength(1)
		const margin = frame[0]!.nodes.find((n) => n.type === 'decl' && n.prop === 'margin') as { value: string } | undefined
		expect(margin?.value).toContain('var(--nxe-rail-w)')
	})

	it('apps cannot push the frame past its bottom edge with a minimum height', () => {
		const frame = rules.filter((r) => FRAME.test(r.selector) && r.nodes.some((n) => n.type === 'decl' && n.prop === 'contain'))
		const min = frame[0]!.nodes.find((n) => n.type === 'decl' && n.prop === 'min-height') as { value: string, important?: boolean } | undefined
		expect(min).toMatchObject({ value: '0', important: true })
	})

	it('a fitted area is pinned to the frame, only inside the frame and only with the rail', () => {
		const fit = rules.filter((r) => r.selector.includes('[data-nxe-fit]'))
		expect(fit).toHaveLength(1)
		for (const s of fit[0]!.selector.split(/,\s*(?![^()]*\))/)) {
			expect(s).toMatch(/^html:has\(meta\[name=["']?nxenhancer-shell["']?\]\[content~=["']?rail["']?\]\)/)
			expect(s).toMatch(/> :is\(#content, ?#content-vue\) \[data-nxe-fit\]$/)
		}
		const decl = Object.fromEntries(fit[0]!.nodes.filter((n) => n.type === 'decl').map((d) => {
			const { prop, value, important } = d as { prop: string, value: string, important?: boolean }
			return [prop, `${value}${important ? ' !important' : ''}`]
		}))
		expect(decl).toMatchObject({ inset: '0 !important', width: '100% !important', height: '100% !important', margin: '0 !important' })
	})

	it('what covers the whole window hangs on body, not in the frame', () => {
		// stage frames and toasts are fixed to the window; inside the frame they would shrink to it
		for (const id of ['#nxe-stage', '#nxe-stage-kept', '#nxe-toasts']) {
			const own = rules.filter((r) => r.selector.split(',').some((s) => s.trim().endsWith(id)))
			expect(own.length, id).toBeGreaterThan(0)
			for (const r of own) {
				expect(r.selector, id).not.toMatch(/#content/)
			}
		}
	})
})
