/**
 * Tabla pública de puntos. Es la única fuente: las comprobaciones leen los puntos de aquí
 * y la página pinta esta misma tabla, así que la nota se puede reproducir a mano.
 *
 * Nota = suma de los puntos base (100 como máximo) + bonificaciones − penalizaciones, sin bajar de 0.
 */

export const POINTS = {
	hsts: { max: 20, long: 17, short: 8, subdomains: 3, preload: 2 },
	csp: {
		max: 35,
		noScriptControl: 20,
		inlineScript: 12,
		wildcardScript: 12,
		evalScript: 5,
		noDefaultSrc: 5,
		cdn: 4,
		objectSrc: 3,
		baseUri: 3,
		insecureSource: 3,
		inlineStyle: 2,
		strictDynamic: 3,
	},
	nosniff: { max: 10 },
	clickjacking: { max: 10, conflicting: 5 },
	referrer: { max: 10, origin: 6, downgrade: 3 },
	permissions: { max: 10, partial: 5, permissive: 3 },
	coop: { max: 5, popups: 4 },
	corp: { bonus: 3 },
	coep: { bonus: 2 },
	transport: { http: 20 },
	cookies: { insecure: 5, minor: 2, cap: 15 },
	cors: { credentials: 20, reflected: 10, nullOrigin: 10 },
	disclosure: { each: 2, cap: 5 },
	obsolete: { each: 1, cap: 3 },
} as const;

export const MAX_BASE = 100;
/** Con alguna comprobación en PELIGRO, la nota no pasa de B (89 puntos). */
export const DANGER_CAP = 89;

export type Grade = 'A+' | 'A' | 'B' | 'C' | 'D' | 'E' | 'F';

export const GRADES: readonly { grade: Grade; min: number; summary: string }[] = [
	{ grade: 'A+', min: 100, summary: 'Tienes todas las cabeceras importantes y bien configuradas.' },
	{ grade: 'A', min: 90, summary: 'Muy buena configuración. Quedan detalles por ajustar.' },
	{ grade: 'B', min: 75, summary: 'Buena base, con alguna protección por mejorar.' },
	{ grade: 'C', min: 60, summary: 'Hay protecciones básicas, pero faltan cabeceras importantes.' },
	{ grade: 'D', min: 45, summary: 'Protección escasa: faltan varias cabeceras importantes.' },
	{ grade: 'E', min: 25, summary: 'Muy poca protección. Empieza por lo marcado como FALTA y PELIGRO.' },
	{ grade: 'F', min: 0, summary: 'Casi sin protección en las cabeceras. Se puede arreglar en poco tiempo.' },
];

export interface ScoreRow {
	check: string;
	condition: string;
	points: string;
}

const P = POINTS;
const plus = (n: number) => `+${n}`;
const minus = (n: number) => `−${n}`;

export const SCORE_TABLE: readonly { title: string; rows: readonly ScoreRow[] }[] = [
	{
		title: 'Puntos base (máximo 100)',
		rows: [
			{ check: 'Content-Security-Policy', condition: 'Política aplicada y sin avisos', points: plus(P.csp.max) },
			{ check: 'Content-Security-Policy', condition: 'No controla los scripts (ni script-src ni default-src)', points: minus(P.csp.noScriptControl) },
			{ check: 'Content-Security-Policy', condition: "Scripts con 'unsafe-inline' efectivo", points: minus(P.csp.inlineScript) },
			{ check: 'Content-Security-Policy', condition: 'Comodines en scripts (*, https:, http:, data:, blob:)', points: minus(P.csp.wildcardScript) },
			{ check: 'Content-Security-Policy', condition: "Scripts con 'unsafe-eval'", points: minus(P.csp.evalScript) },
			{ check: 'Content-Security-Policy', condition: 'Falta default-src', points: minus(P.csp.noDefaultSrc) },
			{ check: 'Content-Security-Policy', condition: 'CDN que permite alojar código de cualquiera', points: minus(P.csp.cdn) },
			{ check: 'Content-Security-Policy', condition: "object-src no es 'none'", points: minus(P.csp.objectSrc) },
			{ check: 'Content-Security-Policy', condition: 'Falta base-uri', points: minus(P.csp.baseUri) },
			{ check: 'Content-Security-Policy', condition: 'Orígenes con http://', points: minus(P.csp.insecureSource) },
			{ check: 'Content-Security-Policy', condition: "Estilos con 'unsafe-inline'", points: minus(P.csp.inlineStyle) },
			{ check: 'Strict-Transport-Security', condition: 'max-age de 6 meses o más', points: plus(P.hsts.long) },
			{ check: 'Strict-Transport-Security', condition: 'max-age de menos de 6 meses', points: plus(P.hsts.short) },
			{ check: 'Strict-Transport-Security', condition: 'Con includeSubDomains', points: plus(P.hsts.subdomains) },
			{ check: 'X-Content-Type-Options', condition: 'nosniff', points: plus(P.nosniff.max) },
			{ check: 'Clickjacking', condition: 'frame-ancestors restrictivo, o X-Frame-Options DENY o SAMEORIGIN', points: plus(P.clickjacking.max) },
			{ check: 'Clickjacking', condition: 'X-Frame-Options con valores contradictorios', points: plus(P.clickjacking.conflicting) },
			{ check: 'Referrer-Policy', condition: 'no-referrer, same-origin, strict-origin o strict-origin-when-cross-origin', points: plus(P.referrer.max) },
			{ check: 'Referrer-Policy', condition: 'origin u origin-when-cross-origin', points: plus(P.referrer.origin) },
			{ check: 'Referrer-Policy', condition: 'no-referrer-when-downgrade', points: plus(P.referrer.downgrade) },
			{ check: 'Permissions-Policy', condition: 'Limita cámara, micrófono y ubicación', points: plus(P.permissions.max) },
			{ check: 'Permissions-Policy', condition: 'Limita solo alguna de las tres', points: plus(P.permissions.partial) },
			{ check: 'Permissions-Policy', condition: 'Abre alguna de las tres a cualquier origen (*)', points: plus(P.permissions.permissive) },
			{ check: 'Cross-Origin-Opener-Policy', condition: 'same-origin', points: plus(P.coop.max) },
			{ check: 'Cross-Origin-Opener-Policy', condition: 'same-origin-allow-popups o noopener-allow-popups', points: plus(P.coop.popups) },
		],
	},
	{
		title: 'Bonificaciones',
		rows: [
			{ check: 'Strict-Transport-Security', condition: 'Lista para preload (1 año, includeSubDomains y preload)', points: plus(P.hsts.preload) },
			{ check: 'Content-Security-Policy', condition: "'strict-dynamic' con nonces o hashes", points: plus(P.csp.strictDynamic) },
			{ check: 'Cross-Origin-Resource-Policy', condition: 'same-origin o same-site', points: plus(P.corp.bonus) },
			{ check: 'Cross-Origin-Embedder-Policy', condition: 'require-corp o credentialless', points: plus(P.coep.bonus) },
		],
	},
	{
		title: 'Penalizaciones',
		rows: [
			{ check: 'HTTPS', condition: 'La respuesta llega por HTTP sin cifrar', points: minus(P.transport.http) },
			{ check: 'CORS', condition: 'Cualquier origen (* o reflejado) con credenciales', points: minus(P.cors.credentials) },
			{ check: 'CORS', condition: 'Refleja un origen de prueba, sin credenciales', points: minus(P.cors.reflected) },
			{ check: 'CORS', condition: 'Permite el origen null', points: minus(P.cors.nullOrigin) },
			{ check: 'Cookies', condition: 'Cada cookie sin Secure o con un prefijo mal usado', points: minus(P.cookies.insecure) },
			{ check: 'Cookies', condition: 'Cada atributo HttpOnly o SameSite que falta', points: minus(P.cookies.minor) },
			{ check: 'Cookies', condition: 'Máximo entre todas las cookies', points: minus(P.cookies.cap) },
			{ check: 'Revelación de información', condition: `Cada cabecera que delata tecnología o versión (máximo ${P.disclosure.cap})`, points: minus(P.disclosure.each) },
			{ check: 'Cabeceras obsoletas', condition: `Cada cabecera obsoleta (máximo ${P.obsolete.cap})`, points: minus(P.obsolete.each) },
		],
	},
];
