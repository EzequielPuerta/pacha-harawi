import type { AssetSystem, AssetWithin } from '@pacha-cms/core';
import { walk } from '../../../doc.js';
import type { DocJSON } from '../../../types.js';

/**
 * What a rendered document needs besides its content: what each asset in it loads on the server, by node id. A version that is being
 * read (`within`) gets the copies its `snapshot` assets froze when it was made.
 */
export async function loadAssetData(
	content: DocJSON,
	assets: AssetSystem,
	options: { within?: AssetWithin; context?: unknown } = {}
): Promise<Record<string, unknown>> {
	const out: Record<string, unknown> = {};
	const jobs: Promise<void>[] = [];
	for (const node of walk(content)) {
		const { id, kind, assetId } = node.attrs ?? {};
		if (
			node.type !== 'asset' ||
			typeof id !== 'string' ||
			typeof kind !== 'string' ||
			typeof assetId !== 'string'
		)
			continue;
		jobs.push(
			assets.resolve({ kind, id: assetId }, options).then(
				(value) => void (out[id] = value ?? null),
				() => void (out[id] = null) // one broken asset must not take the whole page down
			)
		);
	}
	await Promise.all(jobs);
	return out;
}
