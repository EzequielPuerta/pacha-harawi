import { createPacha, definePlugin } from '@pacha-cms/core';
import { people } from './people.js';
import { memoryCollections } from '@pacha-cms/core/collections/memory';
import { describe, expect, it } from 'vitest';
import { createHarawi, DocumentSystem } from '../src/lib/server/index.js';

const create = (options: unknown) => createHarawi(options as never);

describe('createHarawi options', () => {
	it('says what is missing and what to pass', () => {
		expect(() => create({})).toThrow(
			/createHarawi: missing required option "secret" \(signs the passes/
		);
	});

	it('needs no storage itself: createPacha says where to pass it', () => {
		expect(() =>
			createPacha({ plugins: [people(), createHarawi({ secret: 's' }).plugin] })
		).toThrow(/System "harawi.documents" needs collections and none were given.*"harawi"/);
	});

	it("needs someone who knows about people, because opening anyone's document is a permission", () => {
		expect(() =>
			createPacha({ plugins: [createHarawi({ secret: 's' })], collections: memoryCollections() })
		).toThrow(/Plugin "harawi" needs the system "pacha.authorizer"/);
		const pacha = createPacha({
			plugins: [people(), createHarawi({ secret: 's' })],
			collections: memoryCollections()
		});
		expect(pacha.permissions().map((p) => p.key)).toEqual([
			'harawi.documents.write',
			'harawi.documents.admin'
		]);
	});

	it('takes storage from createPacha, from the plugin, or from the system', () => {
		const names = (use: (factory: ReturnType<typeof memoryCollections>) => void) => {
			const seen: string[] = [];
			const inner = memoryCollections();
			use(
				((name: string, options: never) => (seen.push(name), inner(name, options))) as typeof inner
			);
			return seen.sort();
		};
		const both = ['harawi_documents', 'harawi_revisions'];
		// What links documents to the assets they embed is pacha's, and lives where pacha's collections do.
		const withLinks = [...both, 'pacha_asset_links', 'pacha_asset_snapshots'];
		expect(
			names((c) =>
				createPacha({ plugins: [people(), createHarawi({ secret: 's' }).plugin], collections: c })
			)
		).toEqual(withLinks);
		expect(
			names((c) =>
				createPacha({
					plugins: [people(), createHarawi({ secret: 's', collections: c }).plugin],
					collections: memoryCollections()
				})
			)
		).toEqual(both);
		expect(
			names((c) =>
				createPacha({
					plugins: [
						people(),
						createHarawi({ secret: 's', storage: { documents: { collections: c } } }).plugin
					],
					collections: memoryCollections()
				})
			)
		).toEqual(both);
	});

	it('provides its systems, and declares the kind that lets documents embed assets', () => {
		const harawi = createHarawi({ secret: 's' });
		const pacha = createPacha({
			plugins: [
				people(),
				definePlugin({
					name: 'charts',
					assets: [{ key: 'chart', label: 'Chart', resolve: () => ({}) }]
				}),
				harawi.plugin
			],
			collections: memoryCollections()
		});
		expect(pacha.systems().map((s) => s.name)).toEqual([
			'pacha.authorizer',
			'harawi.documents',
			'pacha.assets'
		]);
		expect(pacha.assetKinds().map((k) => k.key)).toEqual(['chart', 'document']);
		expect(harawi.documents).toBe(pacha.system(DocumentSystem));
		expect(harawi.routes).toBe(harawi.routes); // built once, not a system
	});

	it('suggests the right name for a typo', () => {
		expect(() => create({ collections: memoryCollections(), secret: 's', collection: [] })).toThrow(
			/unknown option "collection"\. Did you mean "collections"\?/
		);
	});

	it('accepts the minimal valid config', () => {
		expect(() => createHarawi({ secret: 's' })).not.toThrow();
	});
});

describe('createHarawi nested options', () => {
	const base = () => ({ collections: memoryCollections(), secret: 's' });

	it('requires collab.url when collab is given, and catches a typo in paths', () => {
		expect(() => create({ ...base(), collab: {} })).toThrow(
			/missing required option "collab\.url" \(the public WebSocket address/
		);
		expect(() => create({ ...base(), paths: { editr: '/e' } })).toThrow(
			/unknown option "paths\.editr"\. Did you mean "paths\.editor"\?/
		);
	});

	it('catches a typo inside storage', () => {
		expect(() => create({ ...base(), storage: { document: {} } })).toThrow(
			/unknown option "storage\.document"\. Did you mean "storage\.documents"\?/
		);
	});

	it('accepts valid nested options', () => {
		expect(() =>
			create({ ...base(), collab: { url: 'ws://localhost:1234' }, paths: { editor: '/e' } })
		).not.toThrow();
	});
});
