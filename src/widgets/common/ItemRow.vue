<!--
  - SPDX-FileCopyrightText: 2026 NX Enhancer contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import { X } from 'lucide-vue-next'
import { computed, useSlots } from 'vue'
import { isExternal, safeUrl } from '@/shared/url'

/**
 * One line in a widget: lead (icon, image or a check), title, second line, a quiet note on
 * the right (time, source), optional action and dismiss. Texts are rendered as text; links
 * and images are checked.
 */
const props = defineProps<{
	title: string
	sub?: string
	href?: string | null
	img?: string | null
	meta?: string
	hot?: boolean
	/** the note on the right is a warning: overdue */
	late?: boolean
	plain?: boolean
	tone?: 'ok' | 'warn' | 'err' | ''
	dismissLabel?: string
	busy?: boolean
	done?: boolean
}>()
const emit = defineEmits<{ (e: 'dismiss'): void }>()
const slots = useSlots()

const link = computed(() => safeUrl(props.href ?? '', false))
const external = computed(() => !!link.value && isExternal(link.value))
const image = computed(() => safeUrl(props.img ?? '', true))
// with an action the title is the link, otherwise the whole row
const rowLink = computed(() => !!link.value && !slots.action && !slots.lead)
</script>

<template>
	<li class="nxe-item" :class="{ 'is-busy': busy, 'is-done': done }">
		<component
			:is="rowLink ? 'a' : 'div'"
			class="nxe-item__main"
			:href="rowLink ? link ?? undefined : undefined"
			:target="rowLink && external ? '_blank' : undefined"
			:rel="rowLink && external ? 'noopener noreferrer' : undefined">
			<slot name="lead">
				<span v-if="!plain" class="nxe-ib" :class="tone ? 'nxe-tone-' + tone : ''">
					<img
						v-if="image"
						:src="image"
						alt=""
						loading="lazy"
						referrerpolicy="same-origin">
					<slot v-else name="icon" />
				</span>
			</slot>
			<span class="nxe-item__text">
				<a
					v-if="link && !rowLink"
					class="nxe-item__title"
					:href="link"
					:target="external ? '_blank' : undefined"
					:rel="external ? 'noopener noreferrer' : undefined">{{ title }}</a>
				<span v-else class="nxe-item__title">{{ title }}</span>
				<span v-if="sub" class="nxe-item__sub">{{ sub }}</span>
			</span>
			<span v-if="meta" class="nxe-meta" :class="{ 'is-hot': hot, 'is-late': late }">{{ meta }}</span>
		</component>
		<span v-if="$slots.action" class="nxe-item__action"><slot name="action" /></span>
		<button
			v-if="dismissLabel"
			type="button"
			class="nxe-item__x"
			:disabled="busy"
			:aria-label="dismissLabel + ': ' + title"
			:title="dismissLabel"
			@click="emit('dismiss')">
			<X :size="16" aria-hidden="true" />
		</button>
	</li>
</template>
