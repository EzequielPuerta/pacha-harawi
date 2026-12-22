import type { AssetSystem } from '@pacha-cms/core';
import type { HarawiT } from '../../../messages/index.js';
import type { DocumentSystem } from '../../systems/index.js';

export interface RoutesDeps {
	/** harawi's messages, in the language of the request being served. */
	t: HarawiT;
	documents: DocumentSystem;
	assets: AssetSystem;
	secret: () => string;
	collabUrl?: (url: URL) => string;
	isAdmin: (user: { id?: string; email: string }) => Promise<boolean>;
	/** Where the editor lives (`<path>/<documentId>`): a new document opens there. */
	editorPath: string;
}
