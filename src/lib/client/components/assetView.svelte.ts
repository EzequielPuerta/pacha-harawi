import type { NodeViewRenderer } from '@tiptap/core';
import type { AssetItem, AssetUI } from '@pacha-cms/core';
import { mount, unmount } from 'svelte';
import type { Component } from 'svelte';
import type { HarawiT } from '../../messages/index.js';
import AssetCard from './AssetCard.svelte';

type PreviewProps = {
	ref: { kind: string; id: string };
	item: AssetItem | undefined;
	context: unknown;
};

/**
 * Draws an asset inside the editor: the kind's own `Preview` if it has one, or a card with its title. Whatever it shows is reactive to the
 * node's attributes and to what the picker lists, which arrives after the page loads and again when something new is created.
 */
export function assetView(
	find: (kind: string) => AssetUI | undefined,
	items: () => Record<string, AssetItem[]>,
	context: () => unknown,
	t: HarawiT
): NodeViewRenderer {
	return ({ node }) => {
		const dom = document.createElement('div');
		dom.className = 'pacha-block';
		dom.setAttribute('data-pacha-asset', '');
		dom.contentEditable = 'false';

		const state = $state({ attrs: { ...node.attrs } as Record<string, unknown> });
		const ref = () => ({ kind: String(state.attrs.kind), id: String(state.attrs.assetId) });
		const item = () => items()[ref().kind]?.find((candidate) => candidate.id === ref().id);

		const ui = () => find(ref().kind);
		const Preview = ui()?.Preview as Component<PreviewProps> | undefined;
		const instance = Preview
			? mount(Preview, {
					target: dom,
					props: {
						get ref() {
							return ref();
						},
						get item() {
							return item();
						},
						get context() {
							return context();
						}
					}
				})
			: mount(AssetCard, {
					target: dom,
					props: {
						t,
						get item() {
							return item();
						},
						get label() {
							return ui()?.label ?? ref().kind;
						},
						get missing() {
							return !ui();
						}
					}
				});

		return {
			dom,
			update(updated) {
				if (updated.type !== node.type) return false;
				state.attrs = { ...updated.attrs };
				return true;
			},
			// ProseMirror keeps drag and selection; the card has nothing to type in.
			stopEvent: (event) =>
				!!(event.target as Element | null)?.closest?.('select, input, textarea, button, a, label'),
			ignoreMutation: () => true,
			destroy() {
				unmount(instance);
			}
		};
	};
}
