<script lang="ts">
	import { useMessages } from '@pacha-cms/core/client';
	import { harawiMessages } from '../../messages/index.js';
	import type { AssetItem, AssetUI } from '@pacha-cms/core';
	import { onMount } from 'svelte';

	let {
		ui,
		items = [],
		onpick,
		onclose
	}: {
		ui: AssetUI;
		/** What the person may pick of this kind. */
		items?: AssetItem[];
		/** `created`: it was just made, so the list the editor has does not know it yet. */
		onpick: (id: string, created: boolean) => void;
		onclose: () => void;
	} = $props();

	const t = useMessages(harawiMessages);

	let query = $state('');
	let tab = $state<'pick' | 'create'>(items.length || !ui.create ? 'pick' : 'create');
	let frame = $state<HTMLIFrameElement>();

	const shown = $derived(
		items.filter((item) => item.title.toLowerCase().includes(query.trim().toLowerCase()))
	);
	// The page that creates is the one in the admin menu, told it is inside a dialog.
	const createUrl = $derived(
		ui.create ? `${ui.create.href}${ui.create.href.includes('?') ? '&' : '?'}embed=1` : ''
	);

	onMount(() => {
		// 'pacha:asset-created' is what a creation page says when it is done; only the frame we opened may say it.
		const listen = (event: MessageEvent) => {
			if (event.origin !== location.origin || event.source !== frame?.contentWindow) return;
			const message = event.data as { type?: string; kind?: string; id?: string } | null;
			if (
				message?.type === 'pacha:asset-created' &&
				message.kind === ui.key &&
				typeof message.id === 'string'
			)
				onpick(message.id, true);
		};
		addEventListener('message', listen);
		return () => removeEventListener('message', listen);
	});
</script>

<div class="modal modal-open" role="dialog" aria-modal="true" aria-label={ui.label}>
	<div class="modal-box flex h-[80vh] w-11/12 max-w-3xl flex-col gap-3">
		<div class="flex items-center justify-between">
			<h3 class="text-lg font-semibold">{t('dialog.insert', ui.label)}</h3>
			<button
				type="button"
				class="btn btn-ghost btn-sm"
				aria-label={t('dialog.close')}
				onclick={onclose}
			>
				✕
			</button>
		</div>

		{#if ui.create}
			<div role="tablist" class="tabs tabs-bordered">
				<button
					type="button"
					role="tab"
					class="tab {tab === 'pick' ? 'tab-active' : ''}"
					onclick={() => (tab = 'pick')}
				>
					{t('dialog.pick')}
				</button>
				<button
					type="button"
					role="tab"
					class="tab {tab === 'create' ? 'tab-active' : ''}"
					onclick={() => (tab = 'create')}
				>
					{t('dialog.create')}
				</button>
			</div>
		{/if}

		{#if tab === 'pick'}
			<input
				class="input input-bordered w-full"
				placeholder={t('dialog.search')}
				bind:value={query}
			/>
			<ul class="menu min-h-0 flex-1 overflow-y-auto">
				{#each shown as item (item.id)}
					<li>
						<button type="button" onclick={() => onpick(item.id, false)}>
							<span class="font-medium">{item.title}</span>
							{#if item.description}<span class="text-base-content/60 text-xs">
									{item.description}
								</span>{/if}
						</button>
					</li>
				{:else}
					<li class="text-base-content/60 p-3 text-sm">
						{items.length ? t('dialog.noMatch') : t('dialog.none')}
					</li>
				{/each}
			</ul>
		{:else}
			<iframe
				bind:this={frame}
				title={t('dialog.createTitle', ui.label)}
				src={createUrl}
				class="border-base-300 min-h-0 flex-1 rounded border"
			></iframe>
		{/if}
	</div>
	<button type="button" class="modal-backdrop" aria-label={t('dialog.close')} onclick={onclose}
	></button>
</div>
