import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, ServerLoad } from '@sveltejs/kit';
import { AssetInUseError } from '@pacha-cms/core';
import { parseDoc, withAssetIds } from '../../doc.js';
import type { DocJSON, Document } from '../../types.js';
import { signCollabToken } from '../token.js';
import type { RoutesDeps } from './shared/deps.js';

export type { RoutesDeps } from './shared/deps.js';
export { loadAssetData } from './shared/assets.js';

type User = { id?: string; email: string; firstName: string; lastName: string };
const text = (data: FormData, key: string) => String(data.get(key) ?? '').trim();
const COLORS = [
	'#e11d48',
	'#2563eb',
	'#059669',
	'#d97706',
	'#7c3aed',
	'#0891b2',
	'#db2777',
	'#65a30d'
];
const colorOf = (id: string) =>
	COLORS[[...id].reduce((n, c) => n + c.charCodeAt(0), 0) % COLORS.length];

/** Ready-made `load`/`actions` for the editor screen. */
export function createRoutes(deps: RoutesDeps) {
	const { documents, t } = deps;

	function requireUser(locals: App.Locals): User & { id: string } {
		if (!locals.user?.id) error(401, t('errors.notAuthenticated'));
		return locals.user as User & { id: string };
	}
	async function mine(user: User, doc: Document | null) {
		return doc && (doc.ownerId === user.id || (await deps.isAdmin(user))) ? doc : null;
	}
	const clean = (doc: DocJSON) => withAssetIds(doc);

	const editor = {
		/** `params.id` is the document id. */
		load: (async ({ params, url, locals }) => {
			const user = requireUser(locals);
			const doc = await mine(user, await documents.get(params.id ?? ''));
			if (!doc) error(404, t('errors.documentNotFound'));
			const revisions = (await documents.listRevisions(doc.id)).map(
				({ content: _c, ...rest }) => rest
			);
			const { ydoc: _ydoc, ...document } = doc;
			return {
				document,
				revisions,
				// What this person may pick to insert, by kind. The editor offers it; a kind they cannot list is not offered.
				assetItems: await deps.assets.options(user),
				collab: deps.collabUrl
					? {
							url: deps.collabUrl(url),
							token: signCollabToken(
								{
									documentId: doc.id,
									userId: user.id,
									name: `${user.firstName} ${user.lastName}`.trim() || user.email,
									canEdit: true
								},
								deps.secret()
							),
							color: colorOf(user.id)
						}
					: null
			};
		}) satisfies ServerLoad,
		actions: {
			save: async ({ request, params, locals }) => {
				const user = requireUser(locals);
				if (!(await mine(user, await documents.get(params.id ?? ''))))
					return fail(404, { error: t('errors.documentNotFound') });
				const form = await request.formData();
				const content = parseDoc(text(form, 'content'));
				if (!content) return fail(400, { error: t('errors.contentInvalid') });
				const saved = await documents.saveDraft(params.id!, {
					title: text(form, 'title'),
					content: clean(content)
				});
				return { saved: true, savedAt: saved!.updatedAt };
			},
			publish: async ({ request, params, locals }) => {
				const user = requireUser(locals);
				if (!(await mine(user, await documents.get(params.id ?? ''))))
					return fail(404, { error: t('errors.documentNotFound') });
				const form = await request.formData();
				const content = parseDoc(text(form, 'content'));
				if (!content) return fail(400, { error: t('errors.contentInvalid') });
				const revision = await documents.publish(params.id!, {
					authorId: user.id,
					content: clean(content),
					title: text(form, 'title'),
					note: text(form, 'note')
				});
				return { published: revision!.number };
			},
			unpublish: async ({ params, locals }) => {
				const user = requireUser(locals);
				if (!(await mine(user, await documents.get(params.id ?? ''))))
					return fail(404, { error: t('errors.documentNotFound') });
				await documents.unpublish(params.id!);
				return { unpublished: true };
			},
			revert: async ({ request, params, locals }) => {
				const user = requireUser(locals);
				if (!(await mine(user, await documents.get(params.id ?? ''))))
					return fail(404, { error: t('errors.documentNotFound') });
				const reverted = await documents.revert(
					params.id!,
					text(await request.formData(), 'revisionId')
				);
				if (!reverted) return fail(404, { error: t('errors.revisionMissing') });
				return { reverted: true };
			}
		} satisfies Actions
	};

	/** What the documents screen shows of one: never the content or the collaborative state. */
	const row = ({ id, ownerId, title, publishedRevisionId, createdAt, updatedAt }: Document) => ({
		id,
		ownerId,
		title,
		publishedRevisionId,
		createdAt,
		updatedAt
	});

	const documentsScreen = {
		load: (async ({ url, locals }) => {
			const user = requireUser(locals);
			// `?id=`: the screen is renaming one document, which comes under the same key as the list.
			const id = url.searchParams.get('id');
			if (id) {
				const doc = await mine(user, await documents.get(id));
				if (!doc) error(404, t('errors.documentNotFound'));
				return { documents: row(doc) };
			}
			const all = (await deps.isAdmin(user))
				? await documents.list()
				: await documents.list({ ownerId: user.id });
			return {
				documents: all.map(row).sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
			};
		}) satisfies ServerLoad,
		actions: {
			/** Form: `title`. Opens the editor on the new document. */
			create: async ({ request, locals }) => {
				const user = requireUser(locals);
				const doc = await documents.create({
					ownerId: user.id,
					title: text(await request.formData(), 'title')
				});
				redirect(303, `${deps.editorPath}/${doc.id}`);
			},
			/** Form: `id`, `title`. The content is written in the editor. */
			update: async ({ request, locals }) => {
				const user = requireUser(locals);
				const form = await request.formData();
				if (!(await mine(user, await documents.get(text(form, 'id')))))
					return fail(404, { error: t('errors.documentNotFound') });
				const title = text(form, 'title');
				if (!title) return fail(400, { error: t('errors.titleRequired') });
				await documents.saveDraft(text(form, 'id'), { title });
				return { success: true };
			},
			delete: async ({ request, locals }) => {
				const user = requireUser(locals);
				const doc = await mine(user, await documents.get(text(await request.formData(), 'id')));
				if (!doc) return fail(404, { error: t('errors.documentNotFound') });
				try {
					await documents.remove(doc.id);
				} catch (cause) {
					if (cause instanceof AssetInUseError)
						return fail(409, { error: t('errors.inUse', doc.title, cause.usedBy.length) });
					throw cause;
				}
				return { success: true };
			}
		} satisfies Actions
	};

	return { editor, documents: documentsScreen };
}
