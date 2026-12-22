<script lang="ts">
	import type { AssetUI } from '@pacha-cms/core';
	import RenderNode from './RenderNode.svelte';
	import Marked from './Marked.svelte';
	import { safeSrc } from '../../sanitize.js';
	import type { DocNode } from '../../types.js';

	let {
		node,
		assets,
		assetData
	}: { node: DocNode; assets: Map<string, AssetUI>; assetData: Record<string, unknown> } = $props();

	const ui = $derived(node.type === 'asset' ? assets.get(String(node.attrs?.kind)) : undefined);
	const level = $derived(Math.min(6, Math.max(1, Number(node.attrs?.level) || 2)));
	const src = $derived(node.type === 'image' ? safeSrc(node.attrs?.src) : null);
	const start = $derived(Number(node.attrs?.start) > 1 ? Number(node.attrs?.start) : undefined);
</script>

{#snippet children()}
	{#each node.content ?? [] as child, i (i)}<RenderNode node={child} {assets} {assetData} />{/each}
{/snippet}

{#if node.type === 'asset'}
	<!-- A kind nobody ships any more draws nothing: readers should not see a broken box. -->
	{#if ui}
		{@const Renderer = ui.Renderer as import('svelte').Component<{
			data: unknown;
			ref: { kind: string; id: string };
			params: unknown;
			assets: import('@pacha-cms/core').AssetUI[];
		}>}
		<Renderer
			data={assetData[String(node.attrs?.id)] ?? null}
			ref={{ kind: ui.key, id: String(node.attrs?.assetId) }}
			params={node.attrs?.params ?? null}
			assets={[...assets.values()]}
		/>
	{/if}
{:else if node.type === 'text'}
	<Marked text={node.text ?? ''} marks={node.marks} />
{:else if node.type === 'paragraph'}
	<p>{@render children()}</p>
{:else if node.type === 'heading'}
	<svelte:element this={`h${level}`}>{@render children()}</svelte:element>
{:else if node.type === 'bulletList'}
	<ul>{@render children()}</ul>
{:else if node.type === 'orderedList'}
	<ol {start}>{@render children()}</ol>
{:else if node.type === 'listItem'}
	<li>{@render children()}</li>
{:else if node.type === 'blockquote'}
	<blockquote>{@render children()}</blockquote>
{:else if node.type === 'codeBlock'}
	<pre><code>{@render children()}</code></pre>
{:else if node.type === 'horizontalRule'}
	<hr />
{:else if node.type === 'hardBreak'}
	<br />
{:else if node.type === 'image'}
	{#if src}
		<figure>
			<img
				{src}
				alt={String(node.attrs?.alt ?? '')}
				title={node.attrs?.title ? String(node.attrs.title) : undefined}
				loading="lazy"
			/>
		</figure>
	{/if}
{:else}
	{@render children()}
{/if}
