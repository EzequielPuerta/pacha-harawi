import {
	AssetSystem,
	AuthorizerSystem,
	announceVersion,
	checkOptions,
	composition,
	definePlugin,
	msg,
	provide
} from '@pacha-cms/core';
import type { Plugin } from '@pacha-cms/core';
import { harawiCollections } from './collections.js';
import { harawiMessages } from '../messages/index.js';
import type { HarawiT } from '../messages/index.js';
import type { HarawiConfig } from './config.js';
import { documentKind } from './kinds.js';
import { PERMISSIONS } from './permissions.js';
import { createRoutes } from './routes/index.js';
import { DocumentSystem, DocumentSystemImplementation } from './systems/index.js';

/**
 * Rich-text documents as a pacha plugin: drafts, numbered revisions, live collaboration and a light renderer.
 *
 * Required: `secret`. Storage comes from `createPacha({ collections })`, and the assets editors can insert are the ones the other
 * installed plugins declare. Pass `collections` here only to override that.
 *
 * @example
 * const harawi = createHarawi({
 *   secret: () => env.AUTH_SECRET!            // signs the passes for the collaboration server
 * });
 * const pacha = createPacha({ plugins: [khipu, harawi], collections, blobs });
 */
export function createHarawi(config: HarawiConfig) {
	checkOptions('createHarawi', config, {
		collections: {},
		names: {},
		storage: { fields: { documents: { fields: { collections: {}, blobs: {}, names: {} } } } },
		secret: {
			required:
				'signs the passes for the collaboration server: a string, or a function such as () => env.AUTH_SECRET'
		},
		collab: {
			fields: {
				url: {
					required:
						"the public WebSocket address of the collaboration server, e.g. 'wss://example.com/collab'"
				}
			}
		},
		paths: { fields: { editor: {}, documents: {} } }
	});
	const secret = () => (typeof config.secret === 'function' ? config.secret() : config.secret);
	const collabUrl =
		config.collab &&
		(typeof config.collab.url === 'function'
			? config.collab.url
			: () => config.collab!.url as string);

	// The systems exist once createPacha has built them; the getters of what this returns read them from there.
	const host = composition('harawi');
	// What harawi says, in the language of the request being served: asked of `pacha` when it is needed, not when this runs.
	const t: HarawiT = (key, ...args) => host.pacha.scoped(harawiMessages)(key, ...args);
	const plugin: Plugin = definePlugin({
		name: 'harawi',
		messages: harawiMessages,
		// Opening anyone's documents is a permission like any other: give it to a role. The users plugin answers.
		requires: [AuthorizerSystem],
		permissions: [
			{ key: PERMISSIONS.write, label: msg(harawiMessages, 'permissions.write') },
			{ key: PERMISSIONS.admin, label: msg(harawiMessages, 'permissions.admin') }
		],
		adminNav: config.paths?.documents
			? [
					{
						label: msg(harawiMessages, 'nav.documents'),
						href: config.paths.documents,
						permission: PERMISSIONS.write,
						order: 50
					}
				]
			: undefined,
		assets: [documentKind(host)],
		storage: { collections: config.collections, names: config.names, systems: config.storage },
		onCompose: host.bind,
		systems: [
			provide(DocumentSystem, ({ collections, emit }) => {
				const stores = harawiCollections(collections);
				return new DocumentSystemImplementation(
					stores.documents,
					stores.revisions,
					(within, refs) => announceVersion(emit, within, refs),
					t
				);
			})
		]
	});

	// The `load` and `actions` of the editor screen are not a system (nothing is stored): they are built from the systems, once.
	const routes = host.lazy((pacha) => {
		const authorizer = pacha.system(AuthorizerSystem);
		return createRoutes({
			t,
			documents: pacha.system(DocumentSystem),
			assets: pacha.system(AssetSystem),
			secret,
			collabUrl,
			isAdmin: (user) => authorizer.can(user, PERMISSIONS.admin),
			editorPath: config.paths?.editor ?? '/app/documents'
		});
	});

	return {
		plugin,
		/** The systems, available once the plugin has been composed by `createPacha`. Also reachable with `pacha.system(DocumentSystem)`. */
		get documents() {
			return host.pacha.system(DocumentSystem);
		},
		/** The ready-made `load` and `actions` of the editor screen. */
		get routes() {
			return routes();
		},
		secret,
		paths: { editor: config.paths?.editor ?? '/app/documents' }
	};
}

export type Harawi = ReturnType<typeof createHarawi>;
