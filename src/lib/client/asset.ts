import { useMessages } from '@pacha-cms/core/client';
import type { AssetUI } from '@pacha-cms/core';
import { harawiMessages } from '../messages/index.js';
import PublishedDocument from './components/PublishedDocument.svelte';

/**
 * How the `document` asset looks in the browser: a published revision, drawn with the `AssetUI`s of whatever it embeds (those arrive as
 * the `assets` prop of every renderer, from whoever shows the page).
 */
export function documentAsset(): AssetUI {
	// In the language of the page when called while a component is created; otherwise in the default one.
	const t = useMessages(harawiMessages);
	return { key: 'document', label: t('kinds.document'), Renderer: PublishedDocument };
}
