<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { Creator, RecentFile } from './files'

import { File, FileSpreadsheet, FileText, Image, Music, PenTool, Plus, Presentation, Type, Video } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import NcActionButton from '@nextcloud/vue/components/NcActionButton'
import NcActions from '@nextcloud/vue/components/NcActions'
import WidgetBody from '../common/WidgetBody.vue'
import WidgetHead from '../common/WidgetHead.vue'
import { useLoader } from '../common/useLoader'
import { createFromTemplate, creators, fileName, recentFiles } from './files'
import { locale, t } from '@/shared/l10n'

/**
 * What the person worked on last, as preview tiles in one row, and "New" for the file
 * types the installed office apps register (OnlyOffice, Collabora, Text, Whiteboard, …).
 */
interface Data { files: RecentFile[], creators: Creator[] }
const { data, loading, error, reload } = useLoader<Data>(async () => {
	const [files, cr] = await Promise.all([recentFiles(8), creators().catch(() => [])])
	return { files, creators: cr }
}, 5 * 60 * 1000, 'continue')

const icon = (mime: string) => (/spreadsheet|excel|csv|ods|xlsx?/.test(mime) ? FileSpreadsheet : /presentation|powerpoint|odp|pptx?/.test(mime) ? Presentation : /^image\//.test(mime) ? Image : /^audio\//.test(mime) ? Music : /^video\//.test(mime) ? Video : /draw|graphics|svg|whiteboard|excalidraw/.test(mime) ? PenTool : /markdown|text\/plain|\.md|\.txt/.test(mime) ? Type : /text|document|word|pdf|odt|docx?/.test(mime) ? FileText : File)

// four main kinds as buttons, everything else in a menu
const KINDS = [
	{ k: 'doc', label: () => t('Document'), re: /docx?$|odt$|rtf$|wordprocessing|opendocument\.text|msword/i },
	{ k: 'sheet', label: () => t('Spreadsheet'), re: /xlsx?$|ods$|csv$|spreadsheet|excel/i },
	{ k: 'slides', label: () => t('Presentation'), re: /pptx?$|odp$|presentation|powerpoint/i },
	{ k: 'text', label: () => t('Text'), re: /\.md$|\.txt$|markdown|text\/plain/i },
]
const sorted = computed(() => {
	const main: Array<{ c: Creator, label: string }> = []
	const rest: Creator[] = []
	const used = new Set<string>()
	for (const c of data.value?.creators ?? []) {
		const key = c.extension + ' ' + c.mimetypes.join(' ')
		const kind = KINDS.find((x) => x.re.test(key))
		if (kind && !used.has(kind.k)) {
			used.add(kind.k)
			main.push({ c, label: kind.label() })
		} else {
			rest.push(c)
		}
	}
	main.sort((a, b) => KINDS.findIndex((k) => k.label() === a.label) - KINDS.findIndex((k) => k.label() === b.label))
	return { main, rest }
})
const restLabel = (c: Creator) => c.label.replace(/^(Neue[rs]?|New)\s+/i, '')

const making = ref<{ c: Creator, label: string } | null>(null)
const name = ref('')
const nameError = ref('')
const saving = ref(false)
const input = ref<HTMLInputElement | null>(null)
/**
 * Asks for the name of a new file.
 *
 * @param c the file type
 * @param label its short name
 */
async function start(c: Creator, label: string) {
	making.value = { c, label }
	const d = new Date()
	name.value = label + ' ' + d.toLocaleDateString(locale(), { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/[/\\]/g, '-')
	nameError.value = ''
	await nextTick()
	input.value?.select()
}
/** Creates the file and opens it. */
async function create() {
	if (!making.value) {
		return
	}
	const fn = fileName(name.value, making.value.c.extension)
	if (!fn) {
		nameError.value = t('Please enter a valid file name.')
		return
	}
	saving.value = true
	try {
		window.location.href = await createFromTemplate(fn)
	} catch {
		nameError.value = t('The file could not be created. Maybe it exists already.')
		saving.value = false
	}
}

/**
 * Relative time: "5 min ago", "yesterday", or a date.
 *
 * @param d point in time
 */
function ago(d: Date) {
	const min = Math.round((Date.now() - +d) / 60000)
	const rtf = new Intl.RelativeTimeFormat(locale(), { numeric: 'auto', style: 'short' })
	return min < 60 ? rtf.format(-Math.max(1, min), 'minute') : min < 1440 ? rtf.format(-Math.round(min / 60), 'hour') : min < 2880 ? rtf.format(-1, 'day') : d.toLocaleDateString(locale(), { day: 'numeric', month: 'short' })
}
const folder = (p: string) => p.split('/').slice(-2, -1)[0] || t('Files')

// one row of tiles: tiles that wrap are hidden and taken out of the tab order
const grid = ref<HTMLElement | null>(null)
let ro: ResizeObserver | null = null
/** Marks tiles below the first row. */
function rows() {
	const el = grid.value
	const first = el?.firstElementChild as HTMLElement | null
	if (!el || !first) {
		return
	}
	for (const c of [...el.children] as HTMLElement[]) {
		const second = c.offsetTop > first.offsetTop + 4
		c.classList.toggle('is-row2', second)
		c.toggleAttribute('inert', second)
	}
}
onMounted(() => {
	ro = new ResizeObserver(rows)
})
onBeforeUnmount(() => ro?.disconnect())
/**
 * Watches the tile grid once it exists.
 *
 * @param el the grid element
 */
function setGrid(el: unknown) {
	grid.value = el as HTMLElement | null
	if (grid.value && ro) {
		ro.observe(grid.value)
		nextTick(rows)
	}
}
</script>

<template>
	<WidgetHead>
		<div
			v-if="sorted.main.length || sorted.rest.length"
			class="nxe-newbar"
			role="group"
			:aria-label="t('Create new')">
			<span class="nxe-newbar__l" aria-hidden="true"><Plus :size="14" /> {{ t('New') }}</span>
			<button
				v-for="m in sorted.main"
				:key="m.c.app + m.c.extension"
				type="button"
				class="nxe-nb"
				:title="t('New: {type}', { type: m.label }) + ' (' + m.c.extension + ')'"
				:aria-label="t('New: {type}', { type: m.label })"
				@click="start(m.c, m.label)">
				<component :is="icon(m.c.extension + ' ' + m.c.mimetypes.join(' '))" :size="16" aria-hidden="true" />
				<span class="nxe-nb__t">{{ m.label }}</span>
			</button>
			<NcActions v-if="sorted.rest.length" :aria-label="t('More templates')" variant="tertiary">
				<NcActionButton
					v-for="c in sorted.rest"
					:key="c.app + c.extension"
					closeAfterClick
					@click="start(c, restLabel(c))">
					<template #icon>
						<component :is="icon(c.extension + ' ' + c.mimetypes.join(' '))"
							class="nxe-menu-icon"
							:size="16"
							aria-hidden="true" />
					</template>
					{{ restLabel(c) }}
				</NcActionButton>
			</NcActions>
		</div>
	</WidgetHead>
	<WidgetBody :loading="loading" :error="error" @retry="reload">
		<form v-if="making" class="nxe-inline" @submit.prevent="create">
			<label class="hidden-visually" for="nxe-newname">{{ t('Name of the new {type}', { type: making.label }) }}</label>
			<input
				id="nxe-newname"
				ref="input"
				v-model="name"
				class="nxe-input"
				:aria-invalid="!!nameError"
				aria-describedby="nxe-newname-err"
				maxlength="200"
				@keydown.esc="making = null">
			<button type="submit" class="nxe-btn" :disabled="saving">
				{{ t('Create') }}
			</button>
			<button type="button" class="nxe-btn2" @click="making = null">
				{{ t('Cancel') }}
			</button>
			<p
				v-if="nameError"
				id="nxe-newname-err"
				class="nxe-error"
				role="alert">
				{{ nameError }}
			</p>
		</form>
		<div v-if="data?.files.length" :ref="setGrid" class="nxe-files">
			<a
				v-for="f in data.files"
				:key="f.id"
				class="nxe-file"
				:href="f.href"
				:title="f.path">
				<span class="nxe-thumb" :class="f.preview ? 'is-preview' : 'is-icon'">
					<img
						v-if="f.preview"
						:src="f.preview"
						alt=""
						loading="lazy"
						referrerpolicy="same-origin">
					<component
						:is="icon(f.mime)"
						v-else
						:size="32"
						aria-hidden="true" />
				</span>
				<span class="nxe-item__text">
					<span class="nxe-item__title">{{ f.name }}</span>
					<span class="nxe-item__sub">{{ folder(f.path) }} · {{ ago(f.modified) }}</span>
				</span>
			</a>
		</div>
		<p v-else class="nxe-quiet">
			{{ t('Nothing edited yet') }}
		</p>
	</WidgetBody>
</template>
