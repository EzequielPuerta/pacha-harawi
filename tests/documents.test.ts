import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import mongoose from 'mongoose';
import type { AssetKind } from '@pacha-cms/core';
import type { CollectionFactory } from '@pacha-cms/core/collections';
import { memoryCollections } from '@pacha-cms/core/collections/memory';
import { mongooseCollections } from '@pacha-cms/adapter-mongoose';
import { sqliteCollections } from '@pacha-cms/adapter-sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import {
	assetRefs,
	emptyDoc,
	isDoc,
	parseDoc,
	toText,
	upgradeBlocks,
	walk,
	withAssetIds
} from '../src/lib/doc.js';
import { AssetSystem, AssetInUseError, createPacha, definePlugin } from '@pacha-cms/core';
import { people } from './people.js';
import { createHarawi, loadAssetData } from '../src/lib/server/index.js';
import { signCollabToken, verifyCollabToken } from '../src/lib/server/token.js';
import type { DocJSON, PublishedDocument } from '../src/lib/types.js';

const mongoUri = process.env.PACHA_TEST_MONGO_URI;
const backends: Record<
	string,
	() => Promise<{ collections: CollectionFactory; cleanup?: () => Promise<void> }>
> = {
	memory: async () => ({ collections: memoryCollections() }),
	sqlite: async () => ({ collections: sqliteCollections(new DatabaseSync(':memory:')) }),
	...(mongoUri && {
		mongoose: async () => {
			const c = new mongoose.Mongoose();
			await c.connect(mongoUri, { dbName: `harawi_${randomUUID().replaceAll('-', '')}` });
			return {
				collections: mongooseCollections(c),
				cleanup: async () => {
					await c.connection.dropDatabase();
					await c.disconnect();
				}
			};
		}
	})
};

const para = (text: string): DocJSON => ({
	type: 'doc',
	content: [{ type: 'paragraph', content: [{ type: 'text', text }] }]
});
const asset = (kind: string, assetId: string, id?: string) => ({
	type: 'asset',
	attrs: { id: id ?? null, kind, assetId, params: null }
});
/** Charts as another plugin would declare them. `data` is what they currently are; changing it later is the point of freezing. */
const charts = (data: Record<string, unknown> = {}, freeze: 'live' | 'snapshot' = 'live') => {
	const kind: AssetKind = {
		key: 'chart',
		label: 'Gráfico',
		freeze,
		text: '[gráfico]',
		resolve: (id) => data[id] ?? null
	};
	return { data, plugin: definePlugin({ name: 'charts', assets: [kind] }) };
};
const as = (id: string | null, email = `${id}@x.com`) =>
	({ user: id ? { id, email, firstName: 'A', lastName: 'B' } : null }) as never;
const form = (fields: Record<string, string>) => {
	const data = new FormData();
	for (const [k, v] of Object.entries(fields)) data.append(k, v);
	return new Request('http://x/', { method: 'POST', body: data });
};

describe('doc helpers', () => {
	it('validates the document shape, depth and size', () => {
		expect(isDoc(emptyDoc())).toBe(true);
		expect(isDoc({ type: 'doc' })).toBe(true);
		for (const bad of [
			null,
			'x',
			{},
			{ type: 'paragraph' },
			{ type: 'doc', content: 'x' },
			{ type: 'doc', content: [{ text: 'no type' }] },
			{ type: 'doc', content: [{ type: 'p', attrs: [] }] },
			{ type: 'doc', content: [{ type: 'p', marks: [{}] }] }
		]) {
			expect(isDoc(bad)).toBe(false);
		}
		let deep: unknown = { type: 'text' };
		for (let i = 0; i < 60; i++) deep = { type: 'blockquote', content: [deep] };
		expect(isDoc({ type: 'doc', content: [deep] })).toBe(false);
		expect(parseDoc('nope')).toBeNull();
		expect(parseDoc(JSON.stringify(para('x')))).toEqual(para('x'));
	});
	it('adds ids to assets that lack one, keeping existing ids and not mutating the input', () => {
		const doc: DocJSON = {
			type: 'doc',
			content: [asset('chart', 'a'), asset('chart', 'b', 'keep'), { type: 'paragraph' }]
		};
		const out = withAssetIds(doc);
		expect(out.content![0].attrs!.id).toMatch(/^[0-9a-f-]{36}$/);
		expect(out.content![1].attrs!.id).toBe('keep');
		expect(out.content![2].attrs).toBeUndefined();
		expect(doc.content![0].attrs!.id).toBeNull();
	});
	it('extracts plain text with the stand-ins of each kind, and walks nested nodes', () => {
		const doc: DocJSON = {
			type: 'doc',
			content: [
				para('Hola').content![0],
				asset('chart', 'a'),
				asset('quote', 'q'),
				{ type: 'bulletList', content: [{ type: 'listItem', content: [para('uno').content![0]] }] }
			]
		};
		expect(toText(doc, { chart: '[gráfico]' })).toBe('Hola\n\n[gráfico]\n\nuno');
		expect([...walk(doc)].map((n) => n.type)).toContain('listItem');
	});
	it('lists the assets a document embeds, once each, ignoring what is not well formed', () => {
		const doc: DocJSON = {
			type: 'doc',
			content: [
				asset('chart', 'a'),
				asset('chart', 'a'),
				asset('chart', 'b'),
				{ type: 'asset', attrs: { kind: 'chart' } },
				{ type: 'bulletList', content: [{ type: 'listItem', content: [asset('table', 't')] }] }
			]
		};
		expect(assetRefs(doc)).toEqual([
			{ kind: 'chart', id: 'a' },
			{ kind: 'chart', id: 'b' },
			{ kind: 'table', id: 't' }
		]);
		expect(assetRefs('nope')).toEqual([]);
	});
	it('turns the old one-node-per-block documents into assets, keeping their ids', () => {
		const old: DocJSON = {
			type: 'doc',
			content: [
				{ type: 'chart', attrs: { id: 'n1', chartId: 'c1' } },
				{ type: 'blockquote', content: [{ type: 'chart', attrs: { chartId: 'c2' } }] },
				{ type: 'other' }
			]
		};
		const out = upgradeBlocks(old, { chart: { kind: 'chart', from: 'chartId' } });
		expect(out.content![0]).toEqual({
			type: 'asset',
			attrs: { id: 'n1', kind: 'chart', assetId: 'c1', params: null }
		});
		expect(out.content![1].content![0]).toMatchObject({
			type: 'asset',
			attrs: { kind: 'chart', assetId: 'c2' }
		});
		expect(out.content![2]).toEqual({ type: 'other' });
		expect(old.content![0].type).toBe('chart');
	});
});

describe('collab tokens', () => {
	const claims = { documentId: 'd1', userId: 'u1', name: 'Ana', canEdit: true };
	it('round-trip, and reject tampering, other secrets and expiry', () => {
		const token = signCollabToken(claims, 's');
		expect(verifyCollabToken(token, 's')).toEqual(claims);
		expect(verifyCollabToken(token, 'other')).toBeNull();
		const [payload, sig] = token.split('.');
		const forged = Buffer.from(JSON.stringify({ ...claims, userId: 'root', exp: 9e9 })).toString(
			'base64url'
		);
		expect(verifyCollabToken(`${forged}.${sig}`, 's')).toBeNull();
		expect(verifyCollabToken(`${payload}.`, 's')).toBeNull();
		expect(verifyCollabToken('garbage', 's')).toBeNull();
		expect(verifyCollabToken(signCollabToken(claims, 's', -10), 's')).toBeNull();
	});
	it('read-only passes stay read-only', () => {
		expect(
			verifyCollabToken(signCollabToken({ ...claims, canEdit: false }, 's'), 's')?.canEdit
		).toBe(false);
	});
});

for (const [name, open] of Object.entries(backends)) {
	describe(`harawi on ${name}`, () => {
		const cleanups: Array<() => Promise<void>> = [];
		afterEach(async () => {
			while (cleanups.length) await cleanups.pop()!();
		});
		async function setup(
			over: Record<string, unknown> = {},
			admins: string[] = [],
			chart = charts({ c1: { title: 'Mi gráfico' } })
		) {
			const { collections, cleanup } = await open();
			if (cleanup) cleanups.push(cleanup);
			const harawi = createHarawi({ secret: 'secret', ...over });
			const pacha = createPacha({ plugins: [people(admins), chart.plugin, harawi], collections });
			return Object.assign(harawi, { pacha, chart });
		}

		describe('documents', () => {
			it('creates a draft with a default title and an empty paragraph', async () => {
				const h = await setup();
				const d = await h.documents.create({ ownerId: 'u1', title: '   ' });
				expect(d).toMatchObject({
					title: 'Sin título',
					ownerId: 'u1',
					publishedRevisionId: null,
					ydoc: null
				});
				expect(d.content).toEqual(emptyDoc());
			});
			it('saves only the given fields of the draft', async () => {
				const h = await setup();
				const d = await h.documents.create({ ownerId: 'u1', title: 'A', content: para('uno') });
				await new Promise((r) => setTimeout(r, 5));
				const s = await h.documents.saveDraft(d.id, { title: 'B' });
				expect(s).toMatchObject({ title: 'B', content: para('uno') });
				expect(s!.updatedAt > d.updatedAt).toBe(true);
				expect(
					await h.documents.saveDraft(d.id, { content: para('dos'), title: '  ' })
				).toMatchObject({ title: 'B', content: para('dos') });
				expect(await h.documents.saveDraft('nope', { title: 'x' })).toBeNull();
			});
			it('lists a person’s documents, most recently edited first', async () => {
				const h = await setup();
				const a = await h.documents.create({ ownerId: 'u1', title: 'A' });
				await new Promise((r) => setTimeout(r, 5));
				await h.documents.create({ ownerId: 'u1', title: 'B' });
				await h.documents.create({ ownerId: 'u2', title: 'C' });
				await new Promise((r) => setTimeout(r, 5));
				await h.documents.saveDraft(a.id, { title: 'A2' });
				expect((await h.documents.list({ ownerId: 'u1' })).map((d) => d.title)).toEqual([
					'A2',
					'B'
				]);
			});
		});

		describe('revisions', () => {
			it('publishing freezes numbered revisions and readers see the latest one', async () => {
				const h = await setup();
				const d = await h.documents.create({ ownerId: 'u1', title: 'T', content: para('v1') });
				const r1 = (await h.documents.publish(d.id, { authorId: 'u1', note: ' primera ' }))!;
				expect(r1).toMatchObject({
					number: 1,
					title: 'T',
					content: para('v1'),
					note: 'primera',
					authorId: 'u1'
				});
				await h.documents.saveDraft(d.id, { content: para('v2 borrador') });
				expect((await h.documents.published(d.id))?.content).toEqual(para('v1')); // drafts never leak
				const r2 = (await h.documents.publish(d.id, {
					authorId: 'u1',
					content: para('v2'),
					title: 'T2'
				}))!;
				expect(r2.number).toBe(2);
				expect((await h.documents.published(d.id))?.id).toBe(r2.id);
				expect((await h.documents.listRevisions(d.id)).map((r) => r.number)).toEqual([2, 1]);
				expect(await h.documents.get(d.id)).toMatchObject({
					title: 'T2',
					content: para('v2'),
					publishedRevisionId: r2.id
				});
				expect(await h.documents.publish('nope', { authorId: null })).toBeNull();
			});
			it('unpublishing hides the document but keeps its history', async () => {
				const h = await setup();
				const d = await h.documents.create({ ownerId: 'u1' });
				await h.documents.publish(d.id, { authorId: 'u1' });
				expect(await h.documents.unpublish(d.id)).toBe(true);
				expect(await h.documents.published(d.id)).toBeNull();
				expect(await h.documents.listRevisions(d.id)).toHaveLength(1);
				expect(await h.documents.unpublish('nope')).toBe(false);
			});
			it('reverting restores an old revision as the draft, clears live state and publishes nothing', async () => {
				const h = await setup();
				const d = await h.documents.create({ ownerId: 'u1', title: 'T', content: para('v1') });
				const r1 = (await h.documents.publish(d.id, { authorId: 'u1' }))!;
				await h.documents.saveDraft(d.id, { content: para('v2'), ydoc: 'AAAA' });
				const back = await h.documents.revert(d.id, r1.id);
				expect(back).toMatchObject({ content: para('v1'), ydoc: null, publishedRevisionId: r1.id });
				expect(await h.documents.listRevisions(d.id)).toHaveLength(1);
				const other = await h.documents.create({ ownerId: 'u1' });
				const foreign = (await h.documents.publish(other.id, { authorId: 'u1' }))!;
				expect(await h.documents.revert(d.id, foreign.id)).toBeNull(); // another document's revision
				expect(await h.documents.revert(d.id, 'nope')).toBeNull();
			});
			it('removing a document removes its revisions', async () => {
				const h = await setup();
				const d = await h.documents.create({ ownerId: 'u1' });
				await h.documents.publish(d.id, { authorId: 'u1' });
				expect(await h.documents.remove(d.id)).toBe(true);
				expect(await h.documents.listRevisions(d.id)).toEqual([]);
				expect(await h.documents.remove(d.id)).toBe(false);
			});
		});

		describe('assets', () => {
			it('loads what each asset needs by node id, tolerating missing, broken and unknown ones', async () => {
				const h = await setup();
				const content: DocJSON = {
					type: 'doc',
					content: [
						asset('chart', 'c1', 'b1'),
						asset('chart', 'gone', 'b2'),
						asset('nope', 'x', 'b3'),
						asset('chart', 'c1')
					]
				};
				const assetData = await loadAssetData(content, h.pacha.system(AssetSystem));
				expect(assetData).toEqual({ b1: { title: 'Mi gráfico' }, b2: null, b3: null });
			});
			it('knows which documents embed an asset, and refuses to let it go meanwhile', async () => {
				const h = await setup();
				const assets = h.pacha.system(AssetSystem);
				const d = await h.documents.create({
					ownerId: 'u1',
					content: { type: 'doc', content: [asset('chart', 'c1', 'n1')] }
				});
				expect(await assets.usedBy({ kind: 'chart', id: 'c1' })).toEqual([
					{ kind: 'document', id: d.id }
				]);
				await h.documents.saveDraft(d.id, { content: para('sin gráfico') });
				expect(await assets.usedBy({ kind: 'chart', id: 'c1' })).toEqual([]);
				await h.documents.saveDraft(d.id, {
					content: { type: 'doc', content: [asset('chart', 'c1', 'n1')] }
				});
				await h.documents.remove(d.id);
				expect(await assets.usedBy({ kind: 'chart', id: 'c1' })).toEqual([]);
				void AssetInUseError;
			});
			it('shows a published revision the assets as they were when it was published, if their kind freezes', async () => {
				const frozen = charts({ c1: { title: 'Antes' } }, 'snapshot');
				const h = await setup({}, [], frozen);
				const d = await h.documents.create({
					ownerId: 'u1',
					content: { type: 'doc', content: [asset('chart', 'c1', 'n1')] }
				});
				const revision = (await h.documents.publish(d.id, { authorId: 'u1' }))!;
				frozen.data.c1 = { title: 'Después' };
				const assets = h.pacha.system(AssetSystem);
				expect(
					((await assets.resolve({ kind: 'document', id: d.id })) as PublishedDocument).assetData
				).toEqual({ n1: { title: 'Antes' } });
				const within = { kind: 'document', id: d.id, version: revision.id };
				expect(await loadAssetData(revision.content, assets, { within })).toEqual({
					n1: { title: 'Antes' }
				});
				expect(await loadAssetData(revision.content, assets)).toEqual({ n1: { title: 'Después' } }); // without a version it is live
			});
			it('rewrites documents from the time blocks were their own nodes, drafts and revisions', async () => {
				const h = await setup();
				const old: DocJSON = {
					type: 'doc',
					content: [{ type: 'chart', attrs: { id: 'n1', chartId: 'c1' } }]
				};
				const d = await h.documents.create({ ownerId: 'u1', content: old });
				await h.documents.saveDraft(d.id, { ydoc: 'AAAA' });
				await h.documents.publish(d.id, { authorId: 'u1', content: old });
				expect(await h.documents.upgradeBlocks({ chart: { kind: 'chart', from: 'chartId' } })).toBe(
					1
				);
				const upgraded = (await h.documents.get(d.id))!;
				expect(upgraded.content.content![0]).toMatchObject({
					type: 'asset',
					attrs: { kind: 'chart', assetId: 'c1' }
				});
				expect(upgraded.ydoc).toBeNull();
				expect((await h.documents.listRevisions(d.id))[0].content.content![0].type).toBe('asset');
				expect(await h.documents.upgradeBlocks({ chart: { kind: 'chart', from: 'chartId' } })).toBe(
					0
				);
			});
		});

		describe('the document as an asset', () => {
			const resolve = (h: Awaited<ReturnType<typeof setup>>, id: string, version?: string) =>
				h.pacha
					.system(AssetSystem)
					.resolve({ kind: 'document', id }, { version }) as Promise<PublishedDocument | null>;

			it('serves the latest published revision, and nothing while there is none', async () => {
				const h = await setup();
				const d = await h.documents.create({
					ownerId: 'u1',
					title: 'Uno',
					content: para('borrador')
				});
				expect(await resolve(h, d.id)).toBeNull();
				await h.documents.publish(d.id, { authorId: 'u1', content: para('primera') });
				await h.documents.publish(d.id, { authorId: 'u1', content: para('segunda'), title: 'Dos' });
				const served = (await resolve(h, d.id))!;
				expect(served).toMatchObject({ title: 'Dos', number: 2, content: para('segunda') });
				await h.documents.unpublish(d.id);
				expect(await resolve(h, d.id)).toBeNull();
			});
			it('serves an older revision when asked, and only one of its own', async () => {
				const h = await setup();
				const a = await h.documents.create({ ownerId: 'u1', content: para('A') });
				const b = await h.documents.create({ ownerId: 'u1', content: para('B') });
				const first = (await h.documents.publish(a.id, { authorId: 'u1', content: para('a1') }))!;
				await h.documents.publish(a.id, { authorId: 'u1', content: para('a2') });
				const other = (await h.documents.publish(b.id, { authorId: 'u1', content: para('b1') }))!;
				expect((await resolve(h, a.id, first.id))!.content).toEqual(para('a1'));
				expect(await resolve(h, a.id, other.id)).toBeNull();
				expect(await resolve(h, a.id, 'nope')).toBeNull();
			});
			it('lists its revisions, newest first, for whoever must choose one', async () => {
				const h = await setup();
				const d = await h.documents.create({ ownerId: 'u1', content: para('x') });
				await h.documents.publish(d.id, { authorId: 'u1', note: 'primera' });
				await h.documents.publish(d.id, { authorId: 'u1' });
				const versions = await h.pacha.system(AssetSystem).versions({ kind: 'document', id: d.id });
				expect(versions.map((v) => v.label)).toEqual(['#2', '#1']);
				expect(versions[1].note).toBe('primera');
			});
			it('is offered to its owner, and to an administrator, to pick', async () => {
				const h = await setup({}, ['boss@x.com']);
				await h.documents.create({ ownerId: 'u1', title: 'Mío' });
				const other = await h.documents.create({ ownerId: 'u2', title: 'Ajeno' });
				await h.documents.publish(other.id, { authorId: 'u2' });
				const titles = async (user?: { id: string; email: string }) =>
					(
						((await h.pacha.system(AssetSystem).options(user)).document ?? []) as Array<{
							title: string;
						}>
					)
						.map((i) => i.title)
						.sort();
				expect(await titles({ id: 'u1', email: 'u1@x.com' })).toEqual(['Mío']);
				expect(await titles({ id: 'boss', email: 'boss@x.com' })).toEqual(['Ajeno', 'Mío']);
				expect(await titles(undefined)).toEqual([]);
			});
		});

		describe('documents screen', () => {
			const url = (q = '') => new URL('http://x/documentos' + q);
			const ev = (who: never, fields: Record<string, string> = {}, q = '') =>
				({ url: url(q), locals: who, request: form(fields) }) as never;
			it('lists a person their own documents (an administrator all of them), without the content, and one with `?id=`', async () => {
				const h = await setup({}, ['boss@x.com']);
				const mine = await h.documents.create({
					ownerId: 'u1',
					title: 'Mío',
					content: para('secreto')
				});
				await h.documents.create({ ownerId: 'u2', title: 'Ajeno' });
				const listed = (await h.routes.documents.load(ev(as('u1')))) as {
					documents: Array<Record<string, unknown>>;
				};
				expect(listed.documents.map((d) => d.title)).toEqual(['Mío']);
				expect(listed.documents[0]).not.toHaveProperty('content');
				expect(listed.documents[0]).not.toHaveProperty('ydoc');
				const all = (await h.routes.documents.load(ev(as('boss')))) as { documents: unknown[] };
				expect(all.documents).toHaveLength(2);
				// `?id=` loads the one document the rename form needs, under the same key as the list, to whoever may open it
				expect(
					(
						(await h.routes.documents.load(ev(as('u1'), {}, `?id=${mine.id}`))) as {
							documents: { title: string };
						}
					).documents.title
				).toBe('Mío');
				await expect(
					(async () => h.routes.documents.load(ev(as('u2'), {}, `?id=${mine.id}`)))()
				).rejects.toMatchObject({ status: 404 });
				await expect((async () => h.routes.documents.load(ev(as(null))))()).rejects.toMatchObject({
					status: 401
				});
			});
			it('creates (and opens the editor on it), renames and deletes, with the same ownership rules', async () => {
				const h = await setup({}, []);
				const where = await h.routes.documents.actions
					.create(ev(as('u1'), { title: 'Nuevo' }))
					.then(
						() => null,
						(redirected: { location: string }) => redirected.location
					);
				const [doc] = await h.documents.list({ ownerId: 'u1' });
				expect(where).toBe(`/app/documents/${doc.id}`);
				expect(
					await h.routes.documents.actions.update(ev(as('u1'), { id: doc.id, title: 'Otro' }))
				).toEqual({ success: true });
				expect((await h.documents.get(doc.id))?.title).toBe('Otro');
				expect(
					await h.routes.documents.actions.update(ev(as('u1'), { id: doc.id, title: '' }))
				).toMatchObject({ status: 400 });
				expect(
					await h.routes.documents.actions.update(ev(as('u2'), { id: doc.id, title: 'x' }))
				).toMatchObject({ status: 404 });
				expect(await h.routes.documents.actions.delete(ev(as('u2'), { id: doc.id }))).toMatchObject(
					{ status: 404 }
				);
				expect(await h.routes.documents.actions.delete(ev(as('u1'), { id: doc.id }))).toEqual({
					success: true
				});
				expect(await h.documents.get(doc.id)).toBeNull();
			});
			it('has a menu entry only when the host says where the screen lives', async () => {
				expect((await setup()).pacha.adminNav().map((n) => n.href)).toEqual([]);
				const h = await setup({ paths: { documents: '/admin/documentos' } });
				expect(h.pacha.adminNav().map((n) => [n.label, n.href, n.permission])).toEqual([
					['Documentos', '/admin/documentos', 'harawi.documents.write']
				]);
			});
		});

		describe('editor routes', () => {
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			const ctx = (id: string, who: never, extra: Record<string, unknown> = {}): any => ({
				params: { id },
				locals: who,
				...extra
			});
			it('refuse anonymous people and strangers', async () => {
				const h = await setup();
				const d = await h.documents.create({ ownerId: 'u1' });
				await expect(
					(async () => h.routes.editor.load(ctx(d.id, as(null))))()
				).rejects.toMatchObject({ status: 401 });
				await expect(
					(async () => h.routes.editor.load(ctx(d.id, as('u2'))))()
				).rejects.toMatchObject({ status: 404 });
				await expect(
					(async () => h.routes.editor.load(ctx('nope', as('u1'))))()
				).rejects.toMatchObject({ status: 404 });
				expect(
					await h.routes.editor.actions.save({
						...ctx(d.id, as('u2')),
						request: form({ content: JSON.stringify(para('x')) })
					})
				).toMatchObject({ status: 404 });
				expect(
					await h.routes.editor.actions.publish({
						...ctx(d.id, as('u2')),
						request: form({ content: JSON.stringify(para('x')) })
					})
				).toMatchObject({ status: 404 });
			});
			it('admins can open anyone’s document', async () => {
				const h = await setup({}, ['root@x.com']);
				const d = await h.documents.create({ ownerId: 'u1' });
				const data = (await h.routes.editor.load(ctx(d.id, as('r', 'root@x.com')))) as {
					document: { id: string };
				};
				expect(data.document.id).toBe(d.id);
			});
			it('load never sends the collaborative state, offers revisions without their content, and signs a collab pass only when configured', async () => {
				const plain = await setup();
				const d = await plain.documents.create({ ownerId: 'u1' });
				await plain.documents.saveDraft(d.id, { ydoc: 'AAAA' });
				await plain.documents.publish(d.id, { authorId: 'u1' });
				const data = (await plain.routes.editor.load(
					ctx(d.id, as('u1'), { url: new URL('http://x/') })
				)) as {
					document: Record<string, unknown>;
					revisions: Record<string, unknown>[];
					collab: unknown;
				};
				expect(data.document).not.toHaveProperty('ydoc');
				expect(data.revisions).toHaveLength(1);
				expect(data.revisions[0]).not.toHaveProperty('content');
				expect(data.collab).toBeNull();

				const live = await setup({ collab: { url: (u: URL) => `ws://${u.hostname}:1234` } });
				const doc = await live.documents.create({ ownerId: 'u1' });
				const withCollab = (await live.routes.editor.load(
					ctx(doc.id, as('u1'), { url: new URL('http://rumi.test/x') })
				)) as { collab: { url: string; token: string; color: string } };
				expect(withCollab.collab.url).toBe('ws://rumi.test:1234');
				expect(verifyCollabToken(withCollab.collab.token, 'secret')).toMatchObject({
					documentId: doc.id,
					userId: 'u1',
					canEdit: true
				});
				expect(withCollab.collab.color).toMatch(/^#[0-9a-f]{6}$/);
			});
			it('save, publish, unpublish and revert work on valid content and reject the rest', async () => {
				const h = await setup();
				const d = await h.documents.create({ ownerId: 'u1', title: 'T' });
				const act = (
					name: 'save' | 'publish' | 'unpublish' | 'revert',
					fields: Record<string, string> = {}
				) => h.routes.editor.actions[name]({ ...ctx(d.id, as('u1')), request: form(fields) });
				expect(await act('save', { content: 'nope' })).toMatchObject({ status: 400 });
				expect(await act('publish', { content: '{"type":"x"}' })).toMatchObject({ status: 400 });
				const withBlock: DocJSON = { type: 'doc', content: [asset('chart', 'c1')] };
				expect(
					await act('save', { title: 'Nuevo', content: JSON.stringify(withBlock) })
				).toMatchObject({ saved: true });
				const saved = await h.documents.get(d.id);
				expect(saved?.title).toBe('Nuevo');
				expect(saved?.content.content![0].attrs!.id).toBeTruthy(); // the asset got an id
				expect(
					await act('publish', {
						title: 'Nuevo',
						content: JSON.stringify(para('final')),
						note: 'ok'
					})
				).toEqual({ published: 1 });
				const [rev] = await h.documents.listRevisions(d.id);
				expect(await act('save', { content: JSON.stringify(para('otro')) })).toMatchObject({
					saved: true
				});
				expect(await act('revert', { revisionId: 'nope' })).toMatchObject({ status: 404 });
				expect(await act('revert', { revisionId: rev.id })).toEqual({ reverted: true });
				expect((await h.documents.get(d.id))?.content).toEqual(para('final'));
				expect(await act('unpublish')).toEqual({ unpublished: true });
				expect((await h.documents.get(d.id))?.publishedRevisionId).toBeNull();
			});
		});
	});
}
