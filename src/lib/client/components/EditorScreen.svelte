<script lang="ts">
	import { useLocale, useMessages } from '@pacha-cms/core/client';
	import { harawiMessages } from '../../messages/index.js';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import type { AssetItem, AssetUI } from '@pacha-cms/core';
	import { onDestroy } from 'svelte';
	import type { Snippet } from 'svelte';
	import type { DocJSON } from '../../types.js';
	import Editor, { type CollabOptions, type EditorStatus } from './Editor.svelte';

	type RevisionRow = { id: string; number: number; title: string; note: string; createdAt: Date };

	let {
		data,
		form = null,
		assets = [],
		context,
		backHref,
		previewHref,
		liveHref,
		proseClass = '',
		autosaveMs = 1500,
		panels
	}: {
		/** What `harawi.routes.editor.load` returned. */
		data: {
			document: {
				id: string;
				title: string;
				content: DocJSON;
				publishedRevisionId: string | null;
				updatedAt: Date;
			};
			revisions: RevisionRow[];
			assetItems?: Record<string, AssetItem[]>;
			collab: { url: string; token: string; color: string } | null;
		};
		form?: { error?: string; published?: number; reverted?: boolean; unpublished?: boolean } | null;
		/** The `AssetUI`s of the kinds editors may insert, from the plugins that ship them (e.g. `chartAsset()` of @pacha-cms/khipu). */
		assets?: AssetUI[];
		context?: unknown;
		backHref?: string;
		/** Where the draft can be previewed, if the host has such a page. */
		previewHref?: string;
		/** Where readers see the published version. */
		liveHref?: string;
		/** Classes for the writing area, e.g. the ones the public page uses. */
		proseClass?: string;
		autosaveMs?: number;
		/** More cards for this document, drawn after the ones for publishing and revisions: where the host puts what other plugins offer (chasqui's panel to publish at an address). */
		panels?: Snippet;
	} = $props();

	const t = useMessages(harawiMessages);
	const locale = useLocale();

	let title = $state(data.document.title);
	let editor = $state<ReturnType<typeof Editor>>();
	let save = $state<'saved' | 'dirty' | 'saving' | 'error'>('saved');
	let savedAt = $state(data.document.updatedAt);
	let status = $state<EditorStatus>({ connection: null, people: [] });
	let note = $state('');
	let timer: ReturnType<typeof setTimeout> | undefined;

	const collab = $derived<CollabOptions | null>(
		data.collab
			? { ...data.collab, documentId: data.document.id, name: status.people[0]?.name ?? '' }
			: null
	);
	const published = $derived(data.document.publishedRevisionId);
	const latest = $derived(data.revisions[0]);

	function touch() {
		save = 'dirty';
		clearTimeout(timer);
		timer = setTimeout(persist, autosaveMs);
	}

	async function persist() {
		clearTimeout(timer);
		save = 'saving';
		const body = new FormData();
		body.set('title', title);
		body.set('content', JSON.stringify(editor!.getJSON()));
		try {
			const res = await fetch('?/save', {
				method: 'POST',
				body,
				headers: { 'x-sveltekit-action': 'true' }
			});
			save = res.ok ? 'saved' : 'error';
			if (res.ok) savedAt = new Date();
		} catch {
			save = 'error';
		}
	}

	onDestroy(() => clearTimeout(timer));

	const when = (date: Date) =>
		date.toLocaleString(locale(), { dateStyle: 'short', timeStyle: 'short' });
	const label = $derived(
		{
			saved: t('screen.saved', when(savedAt)),
			dirty: t('screen.dirty'),
			saving: t('screen.saving'),
			error: t('screen.saveError')
		}[save]
	);
</script>

<svelte:window onbeforeunload={(e) => save === 'dirty' && e.preventDefault()} />

<div class="flex flex-col gap-4">
	<div class="flex flex-wrap items-end gap-3">
		{#if backHref}<a class="link" href={backHref}>{t('screen.back')}</a>{/if}
		<label class="form-control min-w-64 flex-1">
			<span class="label-text text-xs">{t('screen.title')}</span>
			<input
				class="input input-bordered w-full"
				bind:value={title}
				oninput={touch}
				aria-label={t('screen.title')}
			/>
		</label>
		<div class="text-base-content/60 text-xs" role="status" aria-live="polite">
			{label}
			{#if status.connection}
				· {status.connection === 'connected'
					? t('screen.live')
					: status.connection === 'connecting'
						? t('screen.connecting')
						: t('screen.offline')}
			{/if}
		</div>
		{#if status.people.length > 1}
			<div class="flex -space-x-2" aria-label={t('screen.editing')}>
				<!-- Two sessions of the same person share name and color, so the position is the only unique key. -->
				{#each status.people as p, i (i)}
					<span class="avatar placeholder">
						<span
							class="w-7 rounded-full text-xs text-white ring-2 ring-white"
							style={`background:${p.color}`}
							title={p.name}
						>
							{p.name.slice(0, 1).toUpperCase()}
						</span>
					</span>
				{/each}
			</div>
		{/if}
		{#if previewHref}<a
				class="btn btn-ghost btn-sm"
				href={previewHref}
				target="_blank"
				rel="noreferrer"
			>
				{t('screen.preview')}
			</a>{/if}
	</div>

	{#if form?.error}<div role="alert" class="alert alert-error"><span>{form.error}</span></div>{/if}
	{#if form?.published}<div role="status" class="alert alert-success">
			<span>{t('screen.publishedVersion', form.published)}</span>
		</div>{/if}
	{#if form?.reverted}<div role="status" class="alert alert-info">
			<span>{t('screen.reverted')}</span>
		</div>{/if}

	<Editor
		bind:this={editor}
		content={data.document.content}
		{assets}
		items={data.assetItems ?? {}}
		{context}
		oncreated={() => invalidateAll()}
		{collab}
		{proseClass}
		onchange={touch}
		onstatus={(s) => (status = s)}
	/>

	<div class="grid gap-4 md:grid-cols-2">
		<form
			method="POST"
			action="?/publish"
			class="card bg-base-100 border-base-300 border"
			use:enhance={({ formData }) => {
				clearTimeout(timer);
				formData.set('title', title);
				formData.set('content', JSON.stringify(editor!.getJSON()));
				return async ({ update }) => {
					await update({ reset: false });
					note = '';
					save = 'saved';
					await invalidateAll();
				};
			}}
		>
			<div class="card-body gap-2">
				<h3 class="card-title text-base">{t('screen.publish')}</h3>
				<p class="text-base-content/60 text-xs">
					{#if published && latest}
						{t('screen.readersSee', latest.number)}
					{:else}
						{t('screen.notPublished')}
					{/if}
				</p>
				<input
					name="note"
					class="input input-bordered input-sm"
					placeholder={t('screen.notePlaceholder')}
					bind:value={note}
				/>
				<div class="card-actions justify-end">
					{#if published}
						<button type="submit" formaction="?/unpublish" class="btn btn-ghost btn-sm">
							{t('screen.unpublish')}
						</button>
					{/if}
					<button class="btn btn-primary btn-sm">{t('screen.publish')}</button>
				</div>
				{#if liveHref && published}<a
						class="link text-xs"
						href={liveHref}
						target="_blank"
						rel="noreferrer"
					>
						{t('screen.viewPublished')}
					</a>{/if}
			</div>
		</form>

		<div class="card bg-base-100 border-base-300 border">
			<div class="card-body gap-2">
				<h3 class="card-title text-base">{t('screen.versions')}</h3>
				{#if data.revisions.length === 0}
					<p class="text-base-content/60 text-xs">{t('screen.noVersions')}</p>
				{:else}
					<ul class="divide-base-300 max-h-48 divide-y overflow-auto text-sm">
						{#each data.revisions as r (r.id)}
							<li class="flex items-center justify-between gap-2 py-1.5">
								<span>
									<strong>v{r.number}</strong> · {when(r.createdAt)}
									{#if r.id === published}<span class="badge badge-success badge-xs">
											{t('screen.publishedBadge')}
										</span>{/if}
									{#if r.note}<span class="text-base-content/60 block text-xs">{r.note}</span>{/if}
								</span>
								<form
									method="POST"
									action="?/revert"
									use:enhance={() =>
										async ({ update }) => {
											await update({ reset: false });
											location.reload();
										}}
								>
									<input type="hidden" name="revisionId" value={r.id} />
									<button
										class="btn btn-ghost btn-xs"
										onclick={(e) =>
											!confirm(t('screen.confirmRestore', r.number)) && e.preventDefault()}
									>
										{t('screen.restore')}
									</button>
								</form>
							</li>
						{/each}
					</ul>
				{/if}
			</div>
		</div>
	</div>

	{@render panels?.()}
</div>
