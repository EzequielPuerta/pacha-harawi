import type { CollectionNames, StorageOverride } from '@pacha-cms/core';
import type { CollectionFactory } from '@pacha-cms/core/collections';

export interface HarawiConfig {
	/** Where drafts and revisions live. Harawi asks it for `harawi_documents` and `harawi_revisions`, with its own schemas and indexes. @default the `collections` of `createPacha` */
	collections?: CollectionFactory;
	/** The real names of the collections, when not the ones this plugin asks for: `{ harawi_documents: 'charts' }`, or a function such as `(name) => name.replace(/^harawi_/, '')`. @default none */
	names?: CollectionNames;
	/** A different place for one of harawi's systems, when it must not follow the rest. @default none */
	storage?: { documents?: StorageOverride };
	/** Signs the passes handed to the collaboration server. Read lazily when it is a function. */
	secret: string | (() => string);
	/** Public WebSocket address of the collaboration server. Omit to edit alone, saving over HTTP. */
	collab?: { url: string | ((requestUrl: URL) => string) };
	/** Where harawi's pages live in your app. Every field is optional. */
	paths?: {
		/** The editor (`<path>/<documentId>`). @default '/app/documents' */
		editor?: string;
		/** The documents screen, listed in the admin menu to people who may write. Omit it to have no entry: a host that keeps its documents inside something else (posts) lists them there. */
		documents?: string;
	};
}
