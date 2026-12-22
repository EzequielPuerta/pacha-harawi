import { describe, expect, it, vi } from 'vitest';
import type { RequestEvent } from '@sveltejs/kit';
import { AuthorizerSystem, createPacha, provide } from '@pacha-cms/core';
import { memoryCollections } from '@pacha-cms/core/collections/memory';
import { createHarawi, harawiMessages } from '../src/lib/server/index.js';

// viracocha's root needs SvelteKit's runtime, which a unit test does not have: only the labels are under test.
vi.mock('viracocha', () => ({
	AttributeType: new Proxy({}, { get: (_, key) => String(key) }),
	AvatarCell: {},
	formatDatetime: () => () => '',
	formatBoolean:
		(yes = 'Yes', no = 'No') =>
		() =>
		(value: unknown) =>
			value ? yes : no
}));

function event(accept?: string) {
	return {
		url: new URL('http://localhost/x'),
		params: {},
		request: new Request('http://localhost/x', {
			headers: accept ? { 'accept-language': accept } : {}
		}),
		cookies: { get: () => undefined, set: () => undefined },
		locals: {} as Record<string, unknown>
	} as unknown as RequestEvent;
}

const plugin = createHarawi({ secret: 'x'.repeat(32), paths: { documents: '/app/documents' } });
const pacha = createPacha({
	plugins: [plugin],
	collections: memoryCollections(),
	systems: [provide(AuthorizerSystem, () => ({ can: async () => true }))]
});

/** Serves a fake request through `pacha.handle`, as a request would be, and returns what `read` saw. */
async function inRequest<T>(
	accept: string | undefined,
	read: (ev: RequestEvent) => Promise<T> | T
): Promise<T> {
	const ev = event(accept);
	let out!: T;
	await pacha.handle({
		event: ev,
		resolve: async () => {
			out = await read(ev);
			return new Response('ok');
		}
	});
	return out;
}

describe('what harawi says', () => {
	it('ships the same keys in Spanish and English, which the type already enforces', () => {
		expect(Object.keys(harawiMessages.catalogs.es!).sort()).toEqual(
			Object.keys(harawiMessages.catalogs.en!).sort()
		);
	});

	it('translates its menu and permission labels, for whoever reads them', async () => {
		const labels = (accept?: string) =>
			inRequest(accept, () => [
				...pacha.adminNav().map((item) => item.label),
				...pacha.permissions().map((permission) => permission.label)
			]);
		const es = await labels();
		const en = await labels('en');
		expect(es.length).toBeGreaterThan(0);
		expect(en).not.toEqual(es);
		expect(await labels('pt-BR')).toEqual(es);
	});

	it('answers an error in the language of the request', async () => {
		const message = async (accept?: string) => {
			try {
				await inRequest(accept, (ev) => plugin.routes.editor.load(ev as never));
			} catch (e) {
				return (e as { body?: { message?: string } }).body?.message;
			}
		};
		expect(await message()).toBe('No autenticado');
		expect(await message('en-US,en;q=0.9')).toBe('Not authenticated');
	});

	it('is overridden by the app, and the app can add a language', async () => {
		const own = createPacha({
			plugins: [createHarawi({ secret: 'x'.repeat(32), paths: { documents: '/app/documents' } })],
			collections: memoryCollections(),
			systems: [provide(AuthorizerSystem, () => ({ can: async () => true }))],
			messages: { pt: { 'harawi.errors.notAuthenticated': 'Não autenticado' } }
		});
		expect(own.locales()).toContain('pt');
		expect(own.translator('pt')('harawi.errors.notAuthenticated')).toBe('Não autenticado');
		expect(own.translator('pt')('harawi.errors.notFound')).toBe(
			own.translator('es')('harawi.errors.notFound')
		);
	});
});

describe('the screen of harawi', () => {
	it('labels its columns in the language it is given', async () => {
		const { documentMetadata } = await import('../src/lib/client/meta.js');
		const { scopedTranslator } = await import('@pacha-cms/core/i18n');
		const en = scopedTranslator(harawiMessages, 'en');
		expect(documentMetadata(en).title.label).toBe('Title');
		expect(documentMetadata(en).publishedRevisionId.formatter()(true)).toBe('Published');
		expect(documentMetadata().title.label).toBe('Título');
	});
});
