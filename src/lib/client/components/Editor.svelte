<script lang="ts">
	import { useMessages } from '@pacha-cms/core/client';
	import { harawiMessages } from '../../messages/index.js';
	import { Editor } from '@tiptap/core';
	import Collaboration from '@tiptap/extension-collaboration';
	import CollaborationCaret from '@tiptap/extension-collaboration-caret';
	import { HocuspocusProvider } from '@hocuspocus/provider';
	import type { AssetItem, AssetUI } from '@pacha-cms/core';
	import { onMount } from 'svelte';
	import * as Y from 'yjs';
	import { buildExtensions } from '../../schema.js';
	import type { DocJSON } from '../../types.js';
	import AssetDialog from './AssetDialog.svelte';
	import { assetView } from './assetView.svelte.js';

	export interface CollabOptions {
		url: string;
		token: string;
		documentId: string;
		name: string;
		color: string;
	}
	export interface EditorStatus {
		/** `null` when editing alone. */
		connection: 'connecting' | 'connected' | 'disconnected' | null;
		people: { name: string; color: string }[];
	}

	let {
		content,
		assets = [],
		items = {},
		context,
		oncreated,
		collab = null,
		onchange,
		onstatus,
		proseClass = '',
		class: className = ''
	}: {
		content: DocJSON;
		/** How each kind of asset looks and is made: the `AssetUI`s the plugins ship. Only these kinds can be inserted. */
		assets?: AssetUI[];
		/** What the person may pick, by kind (what `harawi.routes.editor.load` returns as `assetItems`). */
		items?: Record<string, AssetItem[]>;
		/** Passed to each kind's `Preview`. */
		context?: unknown;
		/** An asset was created from the dialog, so the list of what can be picked is out of date. Reload it. */
		oncreated?: () => void;
		collab?: CollabOptions | null;
		onchange?: (doc: DocJSON) => void;
		onstatus?: (status: EditorStatus) => void;
		/** Extra classes for the writing area, so it can look like the published page. */
		proseClass?: string;
		class?: string;
	} = $props();

	const t = useMessages(harawiMessages);

	let element: HTMLDivElement;
	let editor = $state.raw<Editor | null>(null);
	let tick = $state(0); // bumps on every transaction so toolbar buttons re-read their active state
	let menuOpen = $state(false);
	let dialog = $state<AssetUI | null>(null);

	/** The current document, for saving and publishing. */
	export function getJSON(): DocJSON {
		return (editor?.getJSON() ?? content) as DocJSON;
	}

	const active = (name: string, attrs?: Record<string, unknown>) => {
		void tick;
		return editor?.isActive(name, attrs) ?? false;
	};

	onMount(() => {
		let provider: HocuspocusProvider | null = null;
		const extensions = buildExtensions({
			collaborative: !!collab,
			nodeView: assetView(
				(kind) => assets.find((ui) => ui.key === kind),
				() => items,
				() => context,
				t
			)
		});

		if (collab) {
			const ydoc = new Y.Doc();
			provider = new HocuspocusProvider({
				url: collab.url,
				name: collab.documentId,
				token: collab.token,
				document: ydoc
			});
			let connection: EditorStatus['connection'] = 'connecting';
			const report = () => {
				const people = [...(provider!.awareness?.getStates().values() ?? [])]
					.map((s) => s.user as { name: string; color: string } | undefined)
					.filter((u): u is { name: string; color: string } => !!u);
				onstatus?.({ connection, people });
			};
			provider.on('status', ({ status }: { status: string }) => {
				connection = status as EditorStatus['connection'];
				report();
			});
			provider.on('awarenessChange', report);
			extensions.push(
				Collaboration.configure({ document: ydoc }),
				CollaborationCaret.configure({ provider, user: { name: collab.name, color: collab.color } })
			);
			report();
		} else {
			onstatus?.({ connection: null, people: [] });
		}

		editor = new Editor({
			element,
			extensions,
			// With collaboration the shared document is the source of truth; the server seeds it from the draft.
			content: collab ? undefined : content,
			editorProps: { attributes: { class: `pacha-prose ${proseClass}`.trim() } },
			onTransaction: () => void tick++,
			onUpdate: ({ editor: e }) => onchange?.(e.getJSON() as DocJSON)
		});

		return () => {
			editor?.destroy();
			provider?.destroy();
		};
	});

	function setLink() {
		if (!editor) return;
		const previous = editor.getAttributes('link').href as string | undefined;
		const url = window.prompt(t('editor.linkPrompt'), previous ?? 'https://');
		if (url === null) return;
		if (url.trim() === '') editor.chain().focus().extendMarkRange('link').unsetLink().run();
		else editor.chain().focus().extendMarkRange('link').setLink({ href: url.trim() }).run();
	}
	function addImage() {
		const src = window.prompt(t('editor.imagePrompt'));
		if (src?.trim()) editor?.chain().focus().setImage({ src: src.trim() }).run();
	}
	function insertAsset(ui: AssetUI, id: string, created: boolean) {
		dialog = null;
		const node = { type: 'asset', attrs: { id: crypto.randomUUID(), kind: ui.key, assetId: id } };
		const selection = editor?.state.selection;
		// An asset that is selected would be replaced by the new one: put it after instead.
		if (selection && 'node' in selection)
			editor?.chain().focus().insertContentAt(selection.to, node).run();
		else editor?.chain().focus().insertContent(node).run();
		if (created) oncreated?.();
	}
</script>

{#snippet btn(label: string, run: () => void, isActive = false, title = label)}
	<button
		type="button"
		class="btn btn-ghost btn-xs {isActive ? 'btn-active' : ''}"
		{title}
		aria-pressed={isActive}
		onclick={run}
	>
		{label}
	</button>
{/snippet}

<div class="pacha-editor border-base-300 bg-base-100 rounded-lg border {className}">
	<div
		class="border-base-300 bg-base-200/60 sticky top-0 z-10 flex flex-wrap items-center gap-1 rounded-t-lg border-b p-1.5"
		role="toolbar"
		aria-label={t('toolbar.label')}
	>
		{@render btn(
			'B',
			() => editor?.chain().focus().toggleBold().run(),
			active('bold'),
			t('toolbar.bold')
		)}
		{@render btn(
			'I',
			() => editor?.chain().focus().toggleItalic().run(),
			active('italic'),
			t('toolbar.italic')
		)}
		{@render btn(
			'S',
			() => editor?.chain().focus().toggleStrike().run(),
			active('strike'),
			t('toolbar.strike')
		)}
		{@render btn(
			'</>',
			() => editor?.chain().focus().toggleCode().run(),
			active('code'),
			t('toolbar.code')
		)}
		{@render btn('🔗', setLink, active('link'), t('toolbar.link'))}
		<span class="bg-base-300 mx-1 h-4 w-px"></span>
		{@render btn(
			'H2',
			() => editor?.chain().focus().toggleHeading({ level: 2 }).run(),
			active('heading', { level: 2 }),
			t('toolbar.h2')
		)}
		{@render btn(
			'H3',
			() => editor?.chain().focus().toggleHeading({ level: 3 }).run(),
			active('heading', { level: 3 }),
			t('toolbar.h3')
		)}
		{@render btn(
			`• ${t('toolbar.list')}`,
			() => editor?.chain().focus().toggleBulletList().run(),
			active('bulletList'),
			t('toolbar.list')
		)}
		{@render btn(
			`1. ${t('toolbar.list')}`,
			() => editor?.chain().focus().toggleOrderedList().run(),
			active('orderedList'),
			t('toolbar.orderedList')
		)}
		{@render btn(
			'❝',
			() => editor?.chain().focus().toggleBlockquote().run(),
			active('blockquote'),
			t('toolbar.quote')
		)}
		{@render btn(
			'{ }',
			() => editor?.chain().focus().toggleCodeBlock().run(),
			active('codeBlock'),
			t('toolbar.codeBlock')
		)}
		{@render btn(
			'―',
			() => editor?.chain().focus().setHorizontalRule().run(),
			false,
			t('toolbar.rule')
		)}
		{@render btn('🖼', addImage, false, t('toolbar.image'))}
		{#if !collab}
			<span class="bg-base-300 mx-1 h-4 w-px"></span>
			{@render btn('↶', () => editor?.chain().focus().undo().run(), false, t('toolbar.undo'))}
			{@render btn('↷', () => editor?.chain().focus().redo().run(), false, t('toolbar.redo'))}
		{/if}
		{#if assets.length}
			<span class="bg-base-300 mx-1 h-4 w-px"></span>
			<div class="relative">
				<button
					type="button"
					class="btn btn-primary btn-xs"
					aria-expanded={menuOpen}
					onclick={() => (menuOpen = !menuOpen)}
				>
					{t('toolbar.insert')}
				</button>
				{#if menuOpen}
					<ul
						class="menu bg-base-100 border-base-300 absolute left-0 z-20 mt-1 w-48 rounded-lg border shadow"
					>
						{#each assets as ui (ui.key)}
							<li>
								<button type="button" onclick={() => ((menuOpen = false), (dialog = ui))}>
									{ui.label}
								</button>
							</li>
						{/each}
					</ul>
				{/if}
			</div>
		{/if}
	</div>
	<div bind:this={element} class="p-4"></div>
</div>

{#if dialog}
	{@const ui = dialog}
	<AssetDialog
		{ui}
		items={items[ui.key] ?? []}
		onpick={(id, created) => insertAsset(ui, id, created)}
		onclose={() => (dialog = null)}
	/>
{/if}

<style>
	.pacha-editor :global(.pacha-prose) {
		min-height: 18rem;
		outline: none;
	}
	.pacha-editor :global(.pacha-block) {
		margin: 1rem 0;
		border-radius: 0.5rem;
	}
	.pacha-editor :global(.ProseMirror-selectednode) {
		outline: 2px solid var(--color-primary, #4f46e5);
	}
	.pacha-editor :global(.collaboration-carets__caret) {
		position: relative;
		margin-left: -1px;
		margin-right: -1px;
		border-left: 1px solid;
		border-right: 1px solid;
		word-break: normal;
		pointer-events: none;
	}
	.pacha-editor :global(.collaboration-carets__label) {
		position: absolute;
		top: -1.4em;
		left: -1px;
		font-size: 11px;
		font-weight: 600;
		line-height: 1;
		white-space: nowrap;
		color: #fff;
		padding: 0.1rem 0.3rem;
		border-radius: 3px 3px 3px 0;
		user-select: none;
	}
</style>
