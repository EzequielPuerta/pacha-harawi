<script lang="ts">
	import Marked from './Marked.svelte';
	import { safeHref } from '../../sanitize.js';
	import type { DocNode } from '../../types.js';

	let { text, marks = [] }: { text: string; marks?: NonNullable<DocNode['marks']> } = $props();

	const [mark, ...rest] = $derived(marks);
	const TAGS: Record<string, string> = {
		bold: 'strong',
		italic: 'em',
		strike: 's',
		code: 'code',
		underline: 'u'
	};
	const href = $derived(mark?.type === 'link' ? safeHref(mark.attrs?.href) : null);
</script>

{#if !mark}{text}
{:else if mark.type === 'link'}
	{#if href}<a {href} rel="noopener noreferrer nofollow">
			<Marked {text} marks={rest} />
		</a>{:else}<Marked {text} marks={rest} />{/if}
{:else if TAGS[mark.type]}
	<svelte:element this={TAGS[mark.type]}><Marked {text} marks={rest} /></svelte:element>
{:else}
	<Marked {text} marks={rest} />
{/if}
