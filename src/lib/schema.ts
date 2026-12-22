import { Node, mergeAttributes } from '@tiptap/core';
import type { Extensions, NodeViewRenderer } from '@tiptap/core';
import Image from '@tiptap/extension-image';
import StarterKit from '@tiptap/starter-kit';

/**
 * Every kind of asset is the same node: an atom (no editable text inside), draggable, which says what it is (`kind`, `assetId`) and, when
 * the kind has options of its own, `params`. Adding a kind to the CMS therefore changes nothing in the document model: the editor and
 * the collaboration server need not know which kinds exist.
 */
export function assetNode(nodeView?: NodeViewRenderer) {
	return Node.create({
		name: 'asset',
		group: 'block',
		atom: true,
		draggable: true,
		selectable: true,
		addAttributes() {
			return {
				id: { default: null },
				kind: { default: null },
				assetId: { default: null },
				params: { default: null }
			};
		},
		parseHTML() {
			return [{ tag: 'div[data-pacha-asset]' }];
		},
		renderHTML({ HTMLAttributes }) {
			return ['div', mergeAttributes(HTMLAttributes, { 'data-pacha-asset': '' })];
		},
		...(nodeView ? { addNodeView: () => nodeView } : {})
	});
}

export interface SchemaOptions {
	/** Collaborative editing replaces the local undo history (Yjs keeps its own). */
	collaborative?: boolean;
	/** Draws an asset inside the editor. Only the browser passes this. */
	nodeView?: NodeViewRenderer;
}

/** The document model: what can be written. The editor and the collaboration server build it the same way. */
export function buildExtensions(options: SchemaOptions = {}): Extensions {
	return [
		StarterKit.configure({
			undoRedo: options.collaborative ? false : undefined,
			link: {
				openOnClick: false,
				autolink: true,
				HTMLAttributes: { rel: 'noopener noreferrer nofollow', target: null }
			}
		}),
		Image.configure({ allowBase64: false }),
		assetNode(options.nodeView)
	];
}
