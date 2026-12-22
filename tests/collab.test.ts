import { createServer } from 'node:net';
import { HocuspocusProvider } from '@hocuspocus/provider';
import { getSchema } from '@tiptap/core';
import { prosemirrorJSONToYDoc } from '@tiptap/y-tiptap';
import { memoryCollections } from '@pacha-cms/core/collections/memory';
import { afterEach, describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { createCollabServer, FIELD } from '../src/lib/collab/index.js';
import { buildExtensions } from '../src/lib/schema.js';
import { harawiCollections } from '../src/lib/server/index.js';
import { DocumentSystemImplementation } from '../src/lib/server/systems/documents.js';
import { signCollabToken } from '../src/lib/server/token.js';
import type { DocJSON } from '../src/lib/types.js';

const SECRET = 'collab-secret';
const para = (text: string): DocJSON => ({
	type: 'doc',
	content: [{ type: 'paragraph', content: [{ type: 'text', text }] }]
});

/** An unused port: Hocuspocus treats `listen(0)` as "no port given" and falls back to 80. */
const freePort = () =>
	new Promise<number>((resolve, reject) => {
		const probe = createServer();
		probe.once('error', reject);
		probe.listen(0, '127.0.0.1', () => {
			const { port } = probe.address() as { port: number };
			probe.close(() => resolve(port));
		});
	});

const wait = async (until: () => boolean | Promise<boolean>, ms = 4000) => {
	const start = Date.now();
	while (!(await until())) {
		if (Date.now() - start > ms) throw new Error('timed out waiting for condition');
		await new Promise((r) => setTimeout(r, 25));
	}
};

describe('collaboration server', () => {
	const cleanups: Array<() => Promise<void> | void> = [];
	afterEach(async () => {
		while (cleanups.length) await cleanups.pop()!();
	});

	async function start(content: DocJSON = para('hola')) {
		const collections = memoryCollections();
		const stores = harawiCollections(collections);
		const documents = new DocumentSystemImplementation(stores.documents, stores.revisions);
		const doc = await documents.create({ ownerId: 'u1', title: 'T', content });
		const server = createCollabServer({
			documents,
			secret: SECRET,
			debounce: 30,
			maxDebounce: 100
		});
		const port = await freePort();
		await server.listen(port);
		cleanups.push(() => server.destroy());
		const url = `ws://127.0.0.1:${port}`;

		const connect = (token: string, name = doc.id) => {
			const provider = new HocuspocusProvider({ url, name, token });
			const state = { synced: false, failed: false };
			provider.on('synced', () => (state.synced = true));
			provider.on('authenticationFailed', () => (state.failed = true));
			cleanups.push(() => provider.destroy());
			return { provider, state, text: () => provider.document.getXmlFragment(FIELD).toString() };
		};
		const pass = (userId: string, canEdit = true, documentId = doc.id) =>
			signCollabToken({ documentId, userId, name: userId, canEdit }, SECRET);
		return { documents, doc, connect, pass };
	}

	it('seeds the shared document from the saved draft', async () => {
		const { connect, pass } = await start();
		const a = connect(pass('u1'));
		await wait(() => a.state.synced);
		expect(a.text()).toContain('hola');
	});

	it('syncs edits between two editors and writes the draft back to the database', async () => {
		const { connect, pass, documents, doc } = await start();
		const a = connect(pass('u1'));
		const b = connect(pass('u2'));
		await wait(() => a.state.synced && b.state.synced);

		// Editor A types a new paragraph.
		const p = new Y.XmlElement('paragraph');
		p.insert(0, [new Y.XmlText('desde A')]);
		a.provider.document.getXmlFragment(FIELD).push([p]);
		await wait(() => b.text().includes('desde A'));

		await wait(async () =>
			JSON.stringify((await documents.get(doc.id))!.content).includes('desde A')
		);
		const saved = (await documents.get(doc.id))!;
		expect(saved.ydoc).toBeTruthy();
		expect(saved.content.content?.map((n) => n.type)).toEqual(['paragraph', 'paragraph']);
		expect(saved.content.content?.[0].content?.[0].text).toBe('hola');
	});

	it('a later session starts from the stored live state, not from the draft snapshot', async () => {
		const { connect, pass, documents, doc } = await start();
		const a = connect(pass('u1'));
		await wait(() => a.state.synced);
		const p = new Y.XmlElement('paragraph');
		p.insert(0, [new Y.XmlText('persistido')]);
		a.provider.document.getXmlFragment(FIELD).push([p]);
		await wait(
			async () =>
				!!(await documents.get(doc.id))!.ydoc &&
				JSON.stringify((await documents.get(doc.id))!.content).includes('persistido')
		);
		a.provider.destroy();
		await new Promise((r) => setTimeout(r, 300));

		const c = connect(pass('u3'));
		await wait(() => c.state.synced);
		expect(c.text()).toContain('persistido');
		expect(c.text()).toContain('hola');
	});

	it('rejects bad passes: forged, for another document, or expired', async () => {
		const { connect, doc, pass } = await start();
		const forged = connect('abc.def');
		const other = connect(pass('u1', true, 'another-doc'));
		const expired = connect(
			signCollabToken({ documentId: doc.id, userId: 'u1', name: 'x', canEdit: true }, SECRET, -5)
		);
		await wait(() => forged.state.failed && other.state.failed && expired.state.failed);
		expect([forged, other, expired].every((c) => !c.state.synced)).toBe(true);
	});

	it('a read-only pass can watch but its edits are not kept', async () => {
		const { connect, pass, documents, doc } = await start();
		const writer = connect(pass('u1'));
		const watcher = connect(pass('u2', false));
		await wait(() => writer.state.synced && watcher.state.synced);

		const p = new Y.XmlElement('paragraph');
		p.insert(0, [new Y.XmlText('intruso')]);
		watcher.provider.document.getXmlFragment(FIELD).push([p]);
		const q = new Y.XmlElement('paragraph');
		q.insert(0, [new Y.XmlText('legítimo')]);
		writer.provider.document.getXmlFragment(FIELD).push([q]);

		await wait(() => watcher.text().includes('legítimo'));
		await wait(async () =>
			JSON.stringify((await documents.get(doc.id))!.content).includes('legítimo')
		);
		const stored = JSON.stringify((await documents.get(doc.id))!.content);
		expect(stored).not.toContain('intruso');
		expect(writer.text()).not.toContain('intruso');
	});

	it('keeps assets, with attributes, and gives them ids when the draft is stored', async () => {
		const withBlock: DocJSON = {
			type: 'doc',
			content: [{ type: 'paragraph' }, { type: 'asset', attrs: { kind: 'chart', assetId: 'c1' } }]
		};
		const { connect, pass, documents, doc } = await start(withBlock);
		const a = connect(pass('u1'));
		await wait(() => a.state.synced);
		expect(a.text()).toContain('asset');
		const p = new Y.XmlElement('paragraph');
		p.insert(0, [new Y.XmlText('x')]);
		a.provider.document.getXmlFragment(FIELD).push([p]);
		await wait(async () => (await documents.get(doc.id))!.content.content?.length === 3);
		const block = (await documents.get(doc.id))!.content.content![1];
		expect(block.type).toBe('asset');
		expect(block.attrs).toMatchObject({ kind: 'chart', assetId: 'c1' });
		expect(block.attrs!.id).toBeTruthy();
	});
});

describe('shared schema', () => {
	it('builds one ProseMirror schema with starter nodes, images and the generic asset', () => {
		const schema = getSchema(buildExtensions({ collaborative: true }));
		for (const name of [
			'paragraph',
			'heading',
			'bulletList',
			'blockquote',
			'codeBlock',
			'image',
			'asset'
		])
			expect(schema.nodes[name], name).toBeDefined();
		for (const mark of ['bold', 'italic', 'link', 'code'])
			expect(schema.marks[mark], mark).toBeDefined();
		expect(schema.nodes.asset.spec.atom).toBe(true);
		const ydoc = prosemirrorJSONToYDoc(schema, para('x'), FIELD);
		expect(ydoc.getXmlFragment(FIELD).length).toBe(1);
	});
});
