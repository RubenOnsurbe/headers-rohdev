/** Fichas de cada cabecera. Enlaces a MDN comprobados el 18/12/2026. */
export interface HeaderReference {
	name: string;
	purpose: string;
	recommended: string;
	support: string;
	url: string;
}

const MDN = 'https://developer.mozilla.org/es/docs/Web/HTTP/Reference/Headers';
/** Todavía sin traducir al español en MDN. */
const MDN_EN = 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers';

export const HEADER_REFERENCE: readonly HeaderReference[] = [
	{
		name: 'Content-Security-Policy',
		purpose: 'Indica de dónde se pueden cargar scripts, estilos, imágenes y otros recursos. Es la mejor defensa en cabeceras contra el XSS.',
		recommended: "default-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'",
		support: 'Todos los navegadores actuales.',
		url: `${MDN}/Content-Security-Policy`,
	},
	{
		name: 'Strict-Transport-Security',
		purpose: 'Obliga al navegador a usar siempre HTTPS con tu web, aunque alguien escriba http://.',
		recommended: 'max-age=31536000; includeSubDomains',
		support: 'Todos los navegadores actuales. Solo cuenta si llega por HTTPS.',
		url: `${MDN}/Strict-Transport-Security`,
	},
	{
		name: 'X-Content-Type-Options',
		purpose: 'Evita que el navegador adivine el tipo de un archivo y ejecute como script algo que no lo es.',
		recommended: 'nosniff',
		support: 'Todos los navegadores actuales.',
		url: `${MDN}/X-Content-Type-Options`,
	},
	{
		name: 'X-Frame-Options',
		purpose: 'Impide que otras webs incrusten la tuya en un iframe (clickjacking). La versión moderna es frame-ancestors, en la CSP.',
		recommended: 'DENY o SAMEORIGIN',
		support: 'Todos los navegadores actuales. ALLOW-FROM ya no funciona.',
		url: `${MDN}/X-Frame-Options`,
	},
	{
		name: 'Referrer-Policy',
		purpose: 'Decide cuánto de la URL actual se envía a la página siguiente.',
		recommended: 'strict-origin-when-cross-origin o no-referrer',
		support: 'Todos los navegadores actuales.',
		url: `${MDN}/Referrer-Policy`,
	},
	{
		name: 'Permissions-Policy',
		purpose: 'Limita qué páginas e iframes pueden pedir la cámara, el micrófono, la ubicación y otras capacidades.',
		recommended: 'camera=(), microphone=(), geolocation=()',
		support: 'Chrome, Edge y otros basados en Chromium. Firefox y Safari ignoran la cabecera.',
		url: `${MDN_EN}/Permissions-Policy`,
	},
	{
		name: 'Cross-Origin-Opener-Policy',
		purpose: 'Separa tu ventana de las webs que la abren, para que no puedan controlarla.',
		recommended: 'same-origin, o same-origin-allow-popups si abres ventanas de terceros',
		support: 'Todos los navegadores actuales.',
		url: `${MDN_EN}/Cross-Origin-Opener-Policy`,
	},
	{
		name: 'Cross-Origin-Resource-Policy',
		purpose: 'Decide qué webs pueden cargar tus recursos (imágenes, scripts, archivos).',
		recommended: 'same-origin, o cross-origin en archivos públicos',
		support: 'Todos los navegadores actuales.',
		url: `${MDN}/Cross-Origin-Resource-Policy`,
	},
	{
		name: 'Cross-Origin-Embedder-Policy',
		purpose: 'Exige que los recursos de otros orígenes den permiso para cargarse. Solo hace falta para funciones como SharedArrayBuffer.',
		recommended: 'Ninguno, salvo que la necesites: require-corp',
		support: 'Todos los navegadores actuales. credentialless, no en Safari.',
		url: `${MDN_EN}/Cross-Origin-Embedder-Policy`,
	},
	{
		name: 'Set-Cookie',
		purpose: 'Crea cookies. Secure, HttpOnly y SameSite evitan que se roben o se usen desde otra web.',
		recommended: '__Host-sesion=…; Path=/; Secure; HttpOnly; SameSite=Lax',
		support: 'Todos los navegadores actuales.',
		url: `${MDN}/Set-Cookie`,
	},
	{
		name: 'Access-Control-Allow-Origin',
		purpose: 'Permite que otras webs lean esta respuesta con JavaScript (CORS).',
		recommended: 'Ninguno, o un origen concreto de una lista cerrada',
		support: 'Todos los navegadores actuales.',
		url: `${MDN}/Access-Control-Allow-Origin`,
	},
	{
		name: 'Cache-Control',
		purpose: 'Decide quién puede guardar la respuesta y cuánto tiempo.',
		recommended: 'no-store en páginas con datos personales',
		support: 'Todos los navegadores actuales.',
		url: `${MDN}/Cache-Control`,
	},
];
