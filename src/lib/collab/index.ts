import { Server } from '@hocuspocus/server';
import { getSchema } from '@tiptap/core';
import { prosemirrorJSONToYDoc, yXmlFragmentToProseMirrorRootNode } from '@tiptap/y-tiptap';
import * as Y from 'yjs';
import { withAssetIds } from '../doc.js';
import { buildExtensions } from '../schema.js';
import type { DocumentSystem } from '../server/systems/documents.js';
import { verifyCollabToken } from '../server/token.js';
import type { DocJSON } from '../types.js';

export interface CollabServerConfig {
	documents: DocumentSystem;
	/** The same secret the app signs editor passes with. */
	secret: string | (() => string);
	/** Seconds-of-quiet before a document is written to the database. Default 2000 ms. */
	debounce?: number;
	maxDebounce?: number;
	quiet?: boolean;
}

/** The Yjs field Tiptap's Collaboration extension uses. */
export const FIELD = 'default';

const toBase64 = (update: Uint8Array) => Buffer.from(update).toString('base64');
const fromBase64 = (value: string) => new Uint8Array(Buffer.from(value, 'base64'));

/**
 * A WebSocket server where editors of the same document meet. It owns no data of its own: it loads
 * and stores through the same `DocumentSystem` as the app, so the draft stays in the database.
 *
 *   const server = createCollabServer({ documents: harawi.documents, secret: harawi.secret });
 *   await server.listen(1234);
 */
export function createCollabServer(config: CollabServerConfig) {
	const secret = () => (typeof config.secret === 'function' ? config.secret() : config.secret);
	const schema = () => getSchema(buildExtensions({ collaborative: true }));

	return new Server({
		quiet: config.quiet ?? true,
		debounce: config.debounce ?? 2000,
		maxDebounce: config.maxDebounce ?? 10_000,

		async onAuthenticate({ token, documentName, connectionConfig }) {
			const claims = verifyCollabToken(token, secret());
			if (!claims || claims.documentId !== documentName) throw new Error('Not authorized');
			if (!claims.canEdit) connectionConfig.readOnly = true;
			return { userId: claims.userId, name: claims.name };
		},

		async onLoadDocument({ document, documentName }) {
			const doc = await config.documents.get(documentName);
			if (!doc) throw new Error('Document not found');
			if (doc.ydoc) {
				Y.applyUpdate(document, fromBase64(doc.ydoc));
			} else {
				// First time anyone edits it live: start from the saved draft.
				Y.applyUpdate(
					document,
					Y.encodeStateAsUpdate(prosemirrorJSONToYDoc(schema(), doc.content, FIELD))
				);
			}
		},

		async onStoreDocument({ document, documentName }) {
			const content = yXmlFragmentToProseMirrorRootNode(
				document.getXmlFragment(FIELD),
				schema()
			).toJSON() as DocJSON;
			await config.documents.saveDraft(documentName, {
				content: withAssetIds(content),
				ydoc: toBase64(Y.encodeStateAsUpdate(document))
			});
		}
	});
}
