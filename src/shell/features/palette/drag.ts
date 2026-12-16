/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

export interface DropTarget { index: number, unpin: boolean, el: HTMLElement | null, after: boolean }

export interface DragOptions {
	/** grid of pinned tiles */
	pinGrid: () => HTMLElement | null
	/** container the ghost is appended to (inside the dialog's top layer) */
	layer: () => HTMLElement | null
	onDrop: (target: DropTarget) => void
	onLongPress: () => void
}

/**
 * Sorting by pointer: mouse drags at once, touch after a short press (a short press
 * without moving toggles the pin). Below the pinned grid means "unpin".
 *
 * @param e
 * @param el
 * @param o
 */
export function startDrag(e: PointerEvent, el: HTMLElement, o: DragOptions): { wasDrag: () => boolean } {
	const mouse = e.pointerType === 'mouse'
	let armed = mouse
	let started = false
	let ghost: HTMLElement | null = null
	let target: DropTarget | null = null
	let dragged = false
	const sx = e.clientX
	const sy = e.clientY
	let ox = 0
	let oy = 0
	const lift = armed ? undefined : setTimeout(() => { armed = true; el.classList.add('is-lift') }, 280)

	const noScroll = (ev: TouchEvent) => { if (armed) { ev.preventDefault() } }
	const mark = (t: DropTarget | null) => {
		o.layer()?.querySelectorAll('.drop-before, .drop-after').forEach((x) => x.classList.remove('drop-before', 'drop-after'))
		o.layer()?.classList.toggle('is-unpin', !!t?.unpin)
		t?.el?.classList.add(t.after ? 'drop-after' : 'drop-before')
	}
	const find = (x: number, y: number): DropTarget => {
		const grid = o.pinGrid()
		if (!grid) {
			return { index: 0, unpin: false, el: null, after: false }
		}
		const gr = grid.getBoundingClientRect()
		if (y > gr.bottom + 24) {
			return { index: -1, unpin: true, el: null, after: false }
		}
		let best: DropTarget = { index: 0, unpin: false, el: null, after: false }
		let bd = Infinity
		;[...grid.querySelectorAll<HTMLElement>('.nxe-tile')].forEach((t, i) => {
			const r = t.getBoundingClientRect()
			const cx = r.left + r.width / 2
			const cy = r.top + r.height / 2
			const d = Math.abs(x - cx) + Math.abs(y - cy) * 1.5
			if (d < bd) {
				bd = d
				best = { index: x > cx ? i + 1 : i, unpin: false, el: t, after: x > cx }
			}
		})
		return best
	}
	// move, up and end remove each other as listeners
	/* eslint-disable @typescript-eslint/no-use-before-define */
	const move = (ev: PointerEvent) => {
		const dist = Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy)
		if (!started) {
			if (!armed) {
				if (dist > 10) {
					end()
				}
				return
			}
			if (dist < 6) {
				return
			}
			started = true
			dragged = true
			const r = el.getBoundingClientRect()
			ox = sx - r.left
			oy = sy - r.top
			ghost = el.cloneNode(true) as HTMLElement
			ghost.classList.add('nxe-ghost')
			ghost.removeAttribute('href')
			ghost.style.width = r.width + 'px'
			o.layer()?.appendChild(ghost)
			el.classList.add('is-dragging')
		}
		ev.preventDefault()
		if (ghost) {
			ghost.style.transform = `translate(${ev.clientX - ox}px, ${ev.clientY - oy}px)`
		}
		target = find(ev.clientX, ev.clientY)
		mark(target)
	}
	const end = () => {
		clearTimeout(lift)
		document.removeEventListener('pointermove', move, true)
		document.removeEventListener('pointerup', up, true)
		document.removeEventListener('pointercancel', end, true)
		el.removeEventListener('touchmove', noScroll)
		el.classList.remove('is-lift', 'is-dragging')
		ghost?.remove()
		mark(null)
	}
	/* eslint-enable @typescript-eslint/no-use-before-define */
	const up = () => {
		const pressOnly = !started && armed && !mouse
		end()
		if (pressOnly) {
			dragged = true
			o.onLongPress()
		} else if (started && target) {
			o.onDrop(target)
		}
	}
	document.addEventListener('pointermove', move, true)
	document.addEventListener('pointerup', up, true)
	document.addEventListener('pointercancel', end, true)
	el.addEventListener('touchmove', noScroll, { passive: false })
	return { wasDrag: () => dragged }
}
