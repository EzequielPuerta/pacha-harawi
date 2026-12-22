import type { Infer } from '@pacha-cms/core/collections';
import type { documentSchema, revisionSchema } from './schemas.js';

/** A ProseMirror document as JSON. This is what is stored and rendered; HTML is never stored. */
export interface DocNode {
	type: string;
	attrs?: Record<string, unknown>;
	content?: DocNode[];
	marks?: { type: string; attrs?: Record<string, unknown> }[];
	text?: string;
}
export interface DocJSON {
	type: 'doc';
	content?: DocNode[];
}

/** A document being written. `content` is the working draft; published versions are `Revision`s. */
export type Document = Infer<typeof documentSchema>;

/** An immutable snapshot, created each time the document is published. */
export type Revision = Infer<typeof revisionSchema>;

export type PublicDocument = Omit<Document, 'ydoc'>;

/**
 * What the `document` asset resolves to: a published revision, ready to draw. `assetData` is what each asset inside it needs, by node id,
 * as it was when the revision was made if its kind freezes. It is what `DocRenderer` takes.
 */
export interface PublishedDocument {
	title: string;
	content: DocJSON;
	assetData: Record<string, unknown>;
	/** The revision's id: what `AssetKind.resolve` takes as `version`. */
	version: string;
	number: number;
	publishedAt: Date;
}
