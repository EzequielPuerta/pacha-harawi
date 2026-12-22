import { describe, expect, it } from 'vitest';
import { safeHref, safeSrc } from '../src/lib/sanitize.js';

describe('safeHref', () => {
	it('allows web, mail, phone, anchor and relative links', () => {
		for (const ok of [
			'https://a.com/x?y=1',
			'HTTP://a.com',
			'mailto:a@b.c',
			'tel:+5411',
			'#seccion',
			'/ruta',
			'relativa/ruta',
			'x.html'
		]) {
			expect(safeHref(ok), ok).toBe(ok);
		}
	});
	it('refuses anything that could run code or leave the site by trickery', () => {
		for (const bad of [
			'javascript:alert(1)',
			' JaVaScRiPt:alert(1)',
			'data:text/html;base64,AAAA',
			'vbscript:x',
			'//evil.com',
			'/\\evil.com',
			'file:///etc/passwd',
			'',
			'   ',
			null,
			undefined,
			42
		]) {
			expect(safeHref(bad), String(bad)).toBeNull();
		}
	});
});

describe('safeSrc', () => {
	it('allows https images, site paths and small raster data urls', () => {
		for (const ok of [
			'https://a.com/i.png',
			'http://a.com/i.jpg',
			'/img/a.png',
			'data:image/png;base64,iVBORw0KGgo='
		])
			expect(safeSrc(ok), ok).toBe(ok);
	});
	it('refuses SVG data urls, scripts, protocol-relative urls and non-strings', () => {
		for (const bad of [
			'data:image/svg+xml;base64,PHN2Zz4=',
			'javascript:alert(1)',
			'//evil.com/x.png',
			'relative.png',
			'data:text/html;base64,AA',
			null,
			7
		]) {
			expect(safeSrc(bad), String(bad)).toBeNull();
		}
	});
});
