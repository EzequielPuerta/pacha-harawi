import { datetime, defineSchema, integer, json, text, uuid } from '@pacha-cms/core/collections';
import type { DocJSON } from './types.js';

/**
 * What harawi stores. The entity types (`Document`, `Revision`) are inferred from these, so there is one definition.
 *
 * - `ydoc`: collaborative state (a Yjs update, base64); only set once somebody edits through the collab server.
 * - `publishedRevisionId`: the revision readers see; `null` while nothing has been published.
 * - `number`: 1, 2, 3... per document.
 */
export const documentSchema = defineSchema({
	id: uuid(),
	ownerId: text({ nullable: true }),
	title: text(),
	content: json<DocJSON>(),
	ydoc: text({ nullable: true }),
	publishedRevisionId: uuid({ nullable: true }),
	createdAt: datetime(),
	updatedAt: datetime()
});

export const revisionSchema = defineSchema({
	id: uuid(),
	documentId: uuid(),
	number: integer(),
	title: text(),
	content: json<DocJSON>(),
	authorId: text({ nullable: true }),
	note: text(),
	createdAt: datetime()
});
