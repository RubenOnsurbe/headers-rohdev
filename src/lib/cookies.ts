/** Lectura de Set-Cookie: solo nombre y atributos, nunca el valor. */
export interface Cookie {
	name: string;
	secure: boolean;
	httpOnly: boolean;
	sameSite: 'Strict' | 'Lax' | 'None' | null;
	path: string | null;
	domain: string | null;
	partitioned: boolean;
	prefix: '__Host-' | '__Secure-' | null;
	/** Por el nombre, parece una cookie de sesión o de autenticación. */
	session: boolean;
}

export type CookieIssueId = 'secure' | 'prefix' | 'httponly' | 'samesite' | 'none-insecure';

export interface CookieIssue {
	id: CookieIssueId;
	message: string;
}

const SESSION_NAME = /sess|sid\b|^sid|_sid|auth|token|jwt|login|remember|aspxauth|connect\.sid/i;

export function parseSetCookie(value: string): Cookie {
	const [pair = '', ...parts] = value.split(';');
	const eq = pair.indexOf('=');
	const name = eq > 0 ? pair.slice(0, eq).trim() : '(sin nombre)';
	const attributes = new Map<string, string>();
	for (const part of parts) {
		const i = part.indexOf('=');
		const key = (i === -1 ? part : part.slice(0, i)).trim().toLowerCase();
		// Si un atributo se repite, cuenta el último.
		if (key) attributes.set(key, i === -1 ? '' : part.slice(i + 1).trim());
	}
	const sameSite = attributes.get('samesite')?.toLowerCase();
	const lowerName = name.toLowerCase();
	return {
		name,
		secure: attributes.has('secure'),
		httpOnly: attributes.has('httponly'),
		sameSite: sameSite === 'strict' ? 'Strict' : sameSite === 'lax' ? 'Lax' : sameSite === 'none' ? 'None' : null,
		path: attributes.get('path') ?? null,
		domain: attributes.get('domain') || null,
		partitioned: attributes.has('partitioned'),
		prefix: lowerName.startsWith('__host-') ? '__Host-' : lowerName.startsWith('__secure-') ? '__Secure-' : null,
		session: SESSION_NAME.test(name),
	};
}

export function cookieIssues(cookie: Cookie): CookieIssue[] {
	const issues: CookieIssue[] = [];
	if (cookie.sameSite === 'None' && !cookie.secure) {
		issues.push({ id: 'none-insecure', message: 'SameSite=None sin Secure: los navegadores la rechazan.' });
	} else if (!cookie.secure) {
		issues.push({ id: 'secure', message: 'Sin Secure: puede viajar por HTTP sin cifrar.' });
	}
	if (cookie.prefix === '__Host-' && (!cookie.secure || cookie.path !== '/' || cookie.domain !== null)) {
		issues.push({ id: 'prefix', message: 'El prefijo __Host- exige Secure, Path=/ y no llevar Domain: los navegadores la rechazan.' });
	} else if (cookie.prefix === '__Secure-' && !cookie.secure) {
		issues.push({ id: 'prefix', message: 'El prefijo __Secure- exige Secure: los navegadores la rechazan.' });
	}
	if (!cookie.httpOnly) issues.push({ id: 'httponly', message: 'Sin HttpOnly: JavaScript puede leerla, y un XSS también.' });
	if (cookie.sameSite === null) issues.push({ id: 'samesite', message: 'Sin SameSite: indica Lax o Strict para reducir el riesgo de CSRF.' });
	return issues;
}
