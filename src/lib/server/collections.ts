import type { CollectionFactory } from '@pacha-cms/core/collections';
import { documentSchema, revisionSchema } from '../schemas.js';

/** The two collections harawi keeps, built from a factory. Use it to open the same data from another process (a script, the collab server). */
export function harawiCollections(collections: CollectionFactory) {
	return {
		documents: collections('harawi_documents', {
			schema: documentSchema,
			indexes: [{ fields: ['ownerId'] }]
		}),
		revisions: collections('harawi_revisions', {
			schema: revisionSchema,
			indexes: [{ fields: ['documentId', 'number'], unique: true }]
		})
	};
}
