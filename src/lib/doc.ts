import type { AssetRef } from '@pacha-cms/core';
import type { DocJSON, DocNode } from './types.js';

export const emptyDoc = (): DocJSON => ({ type: 'doc', content: [{ type: 'paragraph' }] });

const MAX_DEPTH = 40;
const MAX_NODES = 50_000;

/** Whether a value is shaped like a ProseMirror doc: nodes with string types, bounded depth and size. */
export function isDoc(value: unknown): value is DocJSON {
	if (!value || typeof value !== 'object' || (value as DocJSON).type !== 'doc') return false;
	let count = 0;
	const ok = (node: unknown, depth: number): boolean => {
		if (!node || typeof node !== 'object' || depth > MAX_DEPTH || ++count > MAX_NODES) return false;
		const n = node as DocNode;
		if (typeof n.type !== 'string') return false;
		if (n.text !== undefined && typeof n.text !== 'string') return false;
		if (
			n.attrs !== undefined &&
			(typeof n.attrs !== 'object' || n.attrs === null || Array.isArray(n.attrs))
		)
			return false;
		if (
			n.marks !== undefined &&
			(!Array.isArray(n.marks) || n.marks.some((m) => !m || typeof m.type !== 'string'))
		)
			return false;
		if (n.content !== undefined)
			return Array.isArray(n.content) && n.content.every((c) => ok(c, depth + 1));
		return true;
	};
	const content = (value as DocJSON).content;
	return content === undefined || (Array.isArray(content) && content.every((c) => ok(c, 1)));
}

export function parseDoc(json: string): DocJSON | null {
	try {
		const value: unknown = JSON.parse(json);
		return isDoc(value) ? value : null;
	} catch {
		return null;
	}
}

/** Gives every asset node an `id` (the renderer keys its data by it). Returns a new doc. */
export function withAssetIds(doc: DocJSON): DocJSON {
	const visit = (node: DocNode): DocNode => {
		const next: DocNode = { ...node };
		if (node.type === 'asset' && !(node.attrs?.id as string | undefined))
			next.attrs = { ...node.attrs, id: crypto.randomUUID() };
		if (node.content) next.content = node.content.map(visit);
		return next;
	};
	return { ...doc, content: doc.content?.map(visit) };
}

/** Every node of the doc, depth first. */
export function* walk(doc: DocJSON | DocNode): Generator<DocNode> {
	const root = doc as DocNode;
	for (const child of root.content ?? []) {
		yield child;
		yield* walk(child);
	}
}

/** The assets a document embeds, once each, in the order they appear. Pure: it is what the `document` kind declares as `embeds.refs`. */
export function assetRefs(doc: DocJSON | unknown): AssetRef[] {
	if (!isDoc(doc)) return [];
	const refs = new Map<string, AssetRef>();
	for (const node of walk(doc)) {
		if (node.type !== 'asset') continue;
		const { kind, assetId } = node.attrs ?? {};
		if (typeof kind === 'string' && typeof assetId === 'string' && kind && assetId)
			refs.set(`${kind}:${assetId}`, { kind, id: assetId });
	}
	return [...refs.values()];
}

/**
 * Plain text: paragraphs separated by blank lines. An asset contributes the stand-in its kind declares (`AssetKind.text`),
 * which you hand over as `{ chart: '[gráfico]' }`.
 */
export function toText(doc: DocJSON, standIns: Record<string, string> = {}): string {
	const out: string[] = [];
	const inline = (node: DocNode): string =>
		node.text ?? (node.type === 'hardBreak' ? '\n' : (node.content ?? []).map(inline).join(''));
	const visit = (node: DocNode) => {
		if (node.type === 'asset') {
			const text = standIns[String(node.attrs?.kind)];
			if (text) out.push(text);
		} else if (node.content?.some((c) => c.text !== undefined || c.type === 'hardBreak')) {
			out.push(inline(node));
		} else {
			node.content?.forEach(visit);
		}
	};
	doc.content?.forEach(visit);
	return out.filter(Boolean).join('\n\n');
}

/**
 * Documents written when each kind of block was its own node (`chart` with a `chartId`) become assets: `{ chart: { kind: 'chart', from: 'chartId' } }`.
 * Returns a new doc; nodes it does not know are left as they are.
 */
export function upgradeBlocks(
	doc: DocJSON,
	legacy: Record<string, { kind: string; from: string }>
): DocJSON {
	const visit = (node: DocNode): DocNode => {
		const rule = legacy[node.type];
		if (rule) {
			const { id, [rule.from]: assetId } = node.attrs ?? {};
			return {
				type: 'asset',
				attrs: { id: id ?? null, kind: rule.kind, assetId: assetId ?? null, params: null }
			};
		}
		return node.content ? { ...node, content: node.content.map(visit) } : node;
	};
	return { ...doc, content: doc.content?.map(visit) };
}
