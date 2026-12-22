import { defineSystem } from '@pacha-cms/core';
import type { AssetRef, AssetWithin } from '@pacha-cms/core';
import type { Collection } from '@pacha-cms/core/collections';
import { assetRefs, emptyDoc, upgradeBlocks } from '../../doc.js';
import { defaultT } from '../../messages/index.js';
import type { HarawiT } from '../../messages/index.js';
import type { DocJSON, Document, Revision } from '../../types.js';

const now = () => new Date();

/** Documents: drafts, numbered revisions, publishing. `harawi.documents`. */
export interface DocumentSystem {
	get(id: string): Promise<Document | null>;
	/** Newest edited first. */
	list(where?: { ownerId?: string | null }): Promise<Document[]>;
	create(input: { ownerId: string | null; title?: string; content?: DocJSON }): Promise<Document>;
	/** Saves the working draft. Only the fields given change. */
	saveDraft(
		id: string,
		patch: { title?: string; content?: DocJSON; ydoc?: string | null }
	): Promise<Document | null>;
	/** Freezes the draft (or `content`, when given) as a new revision and makes it the one readers see. */
	publish(
		id: string,
		options: { authorId: string | null; content?: DocJSON; title?: string; note?: string }
	): Promise<Revision | null>;
	/** Stops showing the document to readers. Its revisions are kept. */
	unpublish(id: string): Promise<boolean>;
	/** The revision readers see, if any. */
	published(id: string): Promise<Revision | null>;
	/** Newest first. */
	listRevisions(documentId: string): Promise<Revision[]>;
	revision(id: string): Promise<Revision | null>;
	/** Puts an old revision back as the working draft. Nothing is published until `publish` is called. */
	revert(id: string, revisionId: string): Promise<Document | null>;
	/** `false` when there was no such document. Refused (AssetInUseError) while something embeds or publishes it. */
	remove(id: string): Promise<boolean>;
	/** Rewrites every draft and revision written when blocks were their own nodes, so they hold assets. Returns how many documents changed. */
	upgradeBlocks(legacy: Record<string, { kind: string; from: string }>): Promise<number>;
}

/** The token: ask for it with `pacha.system(DocumentSystem)`. */
export const DocumentSystem = defineSystem<DocumentSystem>('harawi.documents');

/** The one implementation of `DocumentSystem`, over two collections: the documents and their revisions. */
export class DocumentSystemImplementation implements DocumentSystem {
	constructor(
		private readonly documents: Collection<Document>,
		private readonly revisions: Collection<Revision>,
		/** Called when a revision exists, with what it embeds, so whoever keeps assets can keep the ones that must not change. */
		private readonly announce: (
			within: AssetWithin,
			refs: AssetRef[]
		) => Promise<void> = async () => {},
		/** In the language of the request being served, when harawi built it; Spanish otherwise. */
		private readonly t: HarawiT = defaultT
	) {}

	get(id: string) {
		return this.documents.get(id);
	}

	/** Newest edited first. */
	list(where: { ownerId?: string | null } = {}) {
		return this.documents.find({ where, orderBy: { field: 'updatedAt', direction: 'desc' } });
	}

	async create(input: {
		ownerId: string | null;
		title?: string;
		content?: DocJSON;
	}): Promise<Document> {
		const timestamp = now();
		return this.documents.create({
			ownerId: input.ownerId,
			title: input.title?.trim() || this.t('defaults.untitled'),
			content: input.content ?? emptyDoc(),
			ydoc: null,
			publishedRevisionId: null,
			createdAt: timestamp,
			updatedAt: timestamp
		});
	}

	/** Saves the working draft. Only the fields given change. */
	async saveDraft(
		id: string,
		patch: { title?: string; content?: DocJSON; ydoc?: string | null }
	): Promise<Document | null> {
		const current = await this.documents.get(id);
		if (!current) return null;
		const next: Document = { ...current, updatedAt: now() };
		if (patch.title !== undefined && patch.title.trim()) next.title = patch.title.trim();
		if (patch.content !== undefined) next.content = patch.content;
		if (patch.ydoc !== undefined) next.ydoc = patch.ydoc;
		await this.documents.put(next);
		return next;
	}

	/** Freezes the draft (or `content`, when given) as a new revision and makes it the one readers see. */
	async publish(
		id: string,
		options: { authorId: string | null; content?: DocJSON; title?: string; note?: string }
	): Promise<Revision | null> {
		const doc = await this.documents.get(id);
		if (!doc) return null;
		const content = options.content ?? doc.content;
		const title = options.title?.trim() || doc.title;
		const number = (await this.revisions.count({ documentId: id })) + 1;
		const revision = await this.revisions.create({
			documentId: id,
			number,
			title,
			content,
			authorId: options.authorId,
			note: options.note?.trim() ?? '',
			createdAt: now()
		});
		await this.documents.put({
			...doc,
			title,
			content,
			publishedRevisionId: revision.id,
			updatedAt: now()
		});
		await this.announce({ kind: 'document', id, version: revision.id }, assetRefs(content));
		return revision;
	}

	/** Stops showing the document to readers. Its revisions are kept. */
	async unpublish(id: string): Promise<boolean> {
		const doc = await this.documents.get(id);
		if (!doc) return false;
		await this.documents.put({ ...doc, publishedRevisionId: null, updatedAt: now() });
		return true;
	}

	/** The revision readers see, if any. */
	async published(id: string): Promise<Revision | null> {
		const doc = await this.documents.get(id);
		return doc?.publishedRevisionId ? this.revisions.get(doc.publishedRevisionId) : null;
	}

	/** Newest first. */
	listRevisions(documentId: string) {
		return this.revisions.find({
			where: { documentId },
			orderBy: { field: 'number', direction: 'desc' }
		});
	}

	revision(id: string) {
		return this.revisions.get(id);
	}

	/**
	 * Puts an old revision back as the working draft. The collaborative state is dropped, so anyone
	 * editing right now must reload. Nothing is published until `publish` is called.
	 */
	async revert(id: string, revisionId: string): Promise<Document | null> {
		const revision = await this.revisions.get(revisionId);
		if (!revision || revision.documentId !== id) return null;
		return this.saveDraft(id, { title: revision.title, content: revision.content, ydoc: null });
	}

	async remove(id: string): Promise<boolean> {
		const removed = await this.documents.remove(id);
		for (const revision of await this.revisions.find({ where: { documentId: id } }))
			await this.revisions.remove(revision.id);
		return removed;
	}

	/**
	 * Rewrites every draft and revision written when blocks were their own nodes, so they hold assets (see `upgradeBlocks`). The
	 * collaborative state is dropped, as it holds the old nodes: whoever is editing must reload. Returns how many documents changed.
	 */
	async upgradeBlocks(legacy: Record<string, { kind: string; from: string }>): Promise<number> {
		let changed = 0;
		for (const doc of await this.documents.find()) {
			const content = upgradeBlocks(doc.content, legacy);
			if (JSON.stringify(content) !== JSON.stringify(doc.content)) {
				await this.documents.put({ ...doc, content, ydoc: null, updatedAt: now() });
				changed++;
			}
			for (const revision of await this.revisions.find({ where: { documentId: doc.id } })) {
				const upgraded = upgradeBlocks(revision.content, legacy);
				if (JSON.stringify(upgraded) !== JSON.stringify(revision.content))
					await this.revisions.put({ ...revision, content: upgraded });
			}
		}
		return changed;
	}
}
