/**
 * Oculta los valores de las cookies. Se usa en el servidor, antes de responder,
 * y también en el navegador al leer cabeceras pegadas.
 * Solo quedan el nombre y los atributos conocidos: cualquier otro trozo se oculta.
 */
export const HIDDEN = '[oculto]';

const FLAG_ATTRIBUTES = new Set(['secure', 'httponly', 'partitioned']);
const VALUE_ATTRIBUTES = new Set(['path', 'domain', 'expires', 'max-age', 'samesite', 'priority']);

/** «sid=abc123; Path=/; Secure» → «sid=[oculto]; Path=/; Secure» */
export function redactSetCookie(value: string): string {
	const [pair = '', ...attributes] = value.split(';');
	const eq = pair.indexOf('=');
	// Sin «=», los navegadores lo toman como un valor sin nombre: se oculta entero.
	const head = eq === -1 ? HIDDEN : `${pair.slice(0, eq).trim()}=${HIDDEN}`;
	const rest = attributes
		.map((raw) => {
			const text = raw.trim();
			if (text === '') return null;
			const i = text.indexOf('=');
			const name = (i === -1 ? text : text.slice(0, i)).trim().toLowerCase();
			if (FLAG_ATTRIBUTES.has(name)) return text.slice(0, i === -1 ? undefined : i).trim();
			if (VALUE_ATTRIBUTES.has(name)) return text;
			return HIDDEN;
		})
		.filter((part): part is string => part !== null);
	return [head, ...rest].join('; ');
}

/** Cabeceras cuyo valor entero es secreto: no son de respuesta, pero se pueden pegar por error. */
const SECRET_HEADERS = new Set(['cookie', 'cookie2', 'authorization', 'proxy-authorization']);

export function redactHeader(name: string, value: string): string {
	const lower = name.toLowerCase();
	if (lower === 'set-cookie' || lower === 'set-cookie2') return redactSetCookie(value);
	if (SECRET_HEADERS.has(lower)) return HIDDEN;
	return value;
}

export const redactHeaders = (headers: readonly (readonly [string, string])[]): [string, string][] =>
	headers.map(([name, value]) => [name, redactHeader(name, value)]);
