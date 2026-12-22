import { AssetSystem, AuthorizerSystem, composition, msg } from '@pacha-cms/core';
import type { AssetKind } from '@pacha-cms/core';
import { assetRefs } from '../doc.js';
import { harawiMessages } from '../messages/index.js';
import { documentSchema } from '../schemas.js';
import type { PublishedDocument } from '../types.js';
import { PERMISSIONS } from './permissions.js';
import { loadAssetData } from './routes/index.js';
import { DocumentSystem } from './systems/index.js';

/** What `createHarawi` hands to the kind: the plugin's view of the finished `pacha`, read when something is resolved. */
type Host = ReturnType<typeof composition>;

/** A document, as an asset others can pick, publish and embed. */
export function documentKind(host: Host): AssetKind {
	// A document is an asset like a chart is: others can pick it from a list, publish it at an address (chasqui), embed it. It also composes:
	// it holds references to assets, which is all pacha needs to know who embeds what, to refuse removing what is embedded and to keep the
	// copies a published version must not lose. Making revisions is harawi's job; where they are shown is not.
	const document: AssetKind<PublishedDocument, typeof documentSchema> = {
		key: 'document',
		label: msg(harawiMessages, 'kinds.document'),
		schema: documentSchema,
		embeds: { refs: (entity) => assetRefs(entity.content) },
		// The latest published revision, or the one asked for (it must belong to this document).
		resolve: async (id, { version } = {}) => {
			const documents = host.pacha.system(DocumentSystem);
			const revision = version ? await documents.revision(version) : await documents.published(id);
			if (!revision || revision.documentId !== id) return null;
			const assetData = await loadAssetData(revision.content, host.pacha.system(AssetSystem), {
				within: { kind: 'document', id, version: revision.id }
			});
			return {
				title: revision.title,
				content: revision.content,
				assetData,
				version: revision.id,
				number: revision.number,
				publishedAt: revision.createdAt
			};
		},
		versions: async (id) =>
			(await host.pacha.system(DocumentSystem).listRevisions(id)).map((r) => ({
				id: r.id,
				label: `#${r.number}`,
				createdAt: r.createdAt,
				note: r.note || undefined
			})),
		list: async (user, { query, limit = 200 }) => {
			if (!user) return [];
			const documents = host.pacha.system(DocumentSystem);
			const everyone = await host.pacha.system(AuthorizerSystem).can(user, PERMISSIONS.admin);
			const own = everyone
				? await documents.list()
				: user.id
					? await documents.list({ ownerId: user.id })
					: [];
			const wanted = query?.trim().toLowerCase();
			return own
				.filter((d) => !wanted || d.title.toLowerCase().includes(wanted))
				.slice(0, limit)
				.map((d) => ({
					id: d.id,
					title: d.title,
					description: host.pacha.scoped(harawiMessages)(
						d.publishedRevisionId ? 'kinds.document.published' : 'kinds.document.draft'
					)
				}));
		},
		text: '[documento]'
	};

	return document as AssetKind;
}
