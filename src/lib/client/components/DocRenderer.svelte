<script lang="ts">
	import type { AssetUI } from '@pacha-cms/core';
	import RenderNode from './RenderNode.svelte';
	import type { DocJSON } from '../../types.js';

	let {
		content,
		assets = [],
		assetData = {},
		class: className = ''
	}: {
		content: DocJSON;
		/** The same `AssetUI`s the editor was given. */
		assets?: AssetUI[];
		/** What `harawi.prepare` loaded on the server, keyed by the asset's node id. */
		assetData?: Record<string, unknown>;
		class?: string;
	} = $props();

	const byKind = $derived(new Map(assets.map((ui) => [ui.key, ui])));
</script>

<div class={className}>
	{#each content.content ?? [] as node, i (i)}
		<RenderNode {node} assets={byKind} {assetData} />
	{/each}
</div>
