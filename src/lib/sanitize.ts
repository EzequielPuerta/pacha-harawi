/** Only addresses that cannot run code: http(s), mailto, tel, and relative or anchor links. */
export function safeHref(href: unknown): string | null {
	if (typeof href !== 'string') return null;
	const value = href.trim();
	if (!value) return null;
	if (/^(https?:|mailto:|tel:)/i.test(value)) return value;
	if (
		value.startsWith('#') ||
		(value.startsWith('/') && !value.startsWith('//') && !value.startsWith('/\\'))
	)
		return value;
	// Anything else with a scheme (javascript:, data:, vbscript:...) is refused; a bare relative path is fine.
	if (/^[a-z][a-z0-9+.-]*:/i.test(value) || value.startsWith('/')) return null;
	return value;
}

/** Image sources: http(s), site-relative paths, and small inline raster images. Never SVG data URLs. */
export function safeSrc(src: unknown): string | null {
	if (typeof src !== 'string') return null;
	const value = src.trim();
	if (/^data:image\/(png|jpe?g|gif|webp);base64,[a-z0-9+/=]+$/i.test(value)) return value;
	if (/^https?:\/\//i.test(value)) return value;
	if (value.startsWith('/') && !value.startsWith('//') && !value.startsWith('/\\')) return value;
	return null;
}
