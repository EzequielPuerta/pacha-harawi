import { createHmac, timingSafeEqual } from 'node:crypto';

export interface CollabClaims {
	documentId: string;
	userId: string;
	name: string;
	/** `false` for people who may watch but not type. */
	canEdit: boolean;
}

const sign = (payload: string, secret: string) =>
	createHmac('sha256', secret).update(payload).digest('base64url');

/** A short-lived pass the editor shows to the collaboration server. Signed with the app secret. */
export function signCollabToken(
	claims: CollabClaims,
	secret: string,
	ttlSeconds = 60 * 60
): string {
	const payload = Buffer.from(
		JSON.stringify({ ...claims, exp: Math.floor(Date.now() / 1000) + ttlSeconds })
	).toString('base64url');
	return `${payload}.${sign(payload, secret)}`;
}

export function verifyCollabToken(token: string, secret: string): CollabClaims | null {
	const [payload, signature] = token.split('.');
	if (!payload || !signature) return null;
	const expected = Buffer.from(sign(payload, secret));
	const given = Buffer.from(signature);
	if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
	try {
		const claims = JSON.parse(Buffer.from(payload, 'base64url').toString());
		if (typeof claims.exp !== 'number' || claims.exp < Date.now() / 1000) return null;
		if (typeof claims.documentId !== 'string' || typeof claims.userId !== 'string') return null;
		return {
			documentId: claims.documentId,
			userId: claims.userId,
			name: String(claims.name ?? ''),
			canEdit: claims.canEdit === true
		};
	} catch {
		return null;
	}
}
