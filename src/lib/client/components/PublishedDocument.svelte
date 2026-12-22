<script lang="ts">
	import { useMessages } from '@pacha-cms/core/client';
	import { harawiMessages } from '../../messages/index.js';
	import type { AssetUI } from '@pacha-cms/core';
	import type { PublishedDocument } from '../../types.js';
	import DocRenderer from './DocRenderer.svelte';

	let {
		data,
		assets = [],
		class: className = ''
	}: {
		/** What the `document` asset resolved to on the server: a published revision with the data of each asset inside it. */
		data: PublishedDocument | null;
		/** Every `AssetUI` the page knows: the ones that draw what the document embeds. */
		assets?: AssetUI[];
		class?: string;
	} = $props();

	const t = useMessages(harawiMessages);
</script>

{#if data}
	<DocRenderer content={data.content} {assets} assetData={data.assetData} class={className} />
{:else}
	<div class="alert alert-warning text-sm"><span>{t('published.unavailable')}</span></div>
{/if}
