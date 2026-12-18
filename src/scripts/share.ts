/**
 * Enlace compartido: la URL va en el fragmento (#https://example.com), que el navegador
 * nunca envía al servidor. Se lee al cargar, pero no se analiza nada por su cuenta.
 */
const MAX = 2048;

export function readSharedUrl(): string | null {
	const raw = window.location.hash.slice(1);
	// Los fragmentos de sección (#faq) nunca llevan esquema.
	if (!/^https?:/i.test(raw) || raw.length > MAX) return null;
	try {
		const value = decodeURIComponent(raw).trim();
		return /\s/.test(value) ? null : value;
	} catch {
		return null;
	}
}

/** Se codifica el «%» para que decodeURIComponent devuelva la misma URL. */
export const buildShareLink = (url: string): string => `${window.location.origin}/#${url.replace(/%/g, '%25')}`;
