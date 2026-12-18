/**
 * Validación de la URL antes de resolver nada. La usan la función y el navegador:
 * así una URL interna ni siquiera llega a salir de tu equipo.
 * Es el primer filtro contra SSRF; el segundo es la resolución DNS (safe-lookup.ts).
 */
import { parseIpv4 } from './ipv4.js';
import { parseIpv6 } from './ipv6.js';
import { classifyIpv4, classifyIpv6 } from './ranges.js';

export const MAX_URL_LENGTH = 1800;

/** Sufijos de redes internas o reservados: nunca son webs públicas. */
const INTERNAL_SUFFIXES = [
	'local',
	'localhost',
	'internal',
	'localdomain',
	'lan',
	'corp',
	'home',
	'home.arpa',
	'intranet',
	'private',
	'priv',
	'domain',
	'mshome',
	'workgroup',
	'test',
	'invalid',
	'example',
	'onion',
	'arpa',
];

/** La herramienta no se usa contra sí misma ni contra la plataforma que la aloja. */
const OWN_SUFFIXES = ['rohdev.es', 'vercel.app', 'vercel.com', 'vercel.sh', 'vercel.dev', 'vercel-dns.com', 'vercel-storage.com', 'now.sh'];

/** Direcciones de metadatos que están en rangos públicos (Azure WireServer). */
const EXTRA_BLOCKED_IPV4 = new Set(['168.63.129.16']);

export type UrlCheck =
	| { ok: true; url: URL; hostname: string; isIp: boolean }
	| { ok: false; code: 'URL_INVALIDA' | 'DESTINO_BLOQUEADO'; kind: 'formato' | 'interna' | 'propia'; message: string };

const invalid = (message: string): UrlCheck => ({ ok: false, code: 'URL_INVALIDA', kind: 'formato', message });
const internal = (message: string): UrlCheck => ({ ok: false, code: 'DESTINO_BLOQUEADO', kind: 'interna', message });

/** `true` solo si la IP es pública y enrutable. Ante la duda, `false`. */
export function isPublicIp(address: string): boolean {
	if (address.includes(':')) {
		const v6 = parseIpv6(address);
		if (!v6.ok) return false;
		// 2001::/23 son asignaciones de protocolo del IETF (Teredo, ORCHID, pruebas…): nunca webs.
		if (v6.value >> 105n === 0x20010000n >> 9n) return false;
		return classifyIpv6(v6.value).kind === 'global';
	}
	const v4 = parseIpv4(address);
	if (!v4.ok) return false;
	return !EXTRA_BLOCKED_IPV4.has(address) && classifyIpv4(v4.value).kind === 'publica';
}

const hasSuffix = (host: string, suffix: string) => host === suffix || host.endsWith(`.${suffix}`);

export function validateUrl(input: string): UrlCheck {
	if (typeof input !== 'string' || input.trim() === '') return invalid('Escribe la URL de una web.');
	const text = input.trim();
	if (text.length > MAX_URL_LENGTH) return invalid('La URL es demasiado larga.');
	if (/[\u0000-\u0020\u007f\\]/.test(text)) return invalid('La URL no puede llevar espacios, barras invertidas ni caracteres de control.');

	let url: URL;
	try {
		url = new URL(text);
	} catch {
		return invalid('La URL no es válida. Escríbela así: https://example.com');
	}
	if (url.protocol !== 'http:' && url.protocol !== 'https:') return invalid('Solo se admiten direcciones http:// y https://.');
	if (url.username !== '' || url.password !== '') return invalid('Quita el usuario y la contraseña de la URL: nunca los enviamos.');
	if (url.port !== '' && url.port !== '80' && url.port !== '443') {
		return invalid(`Solo se admiten los puertos 80 y 443, y has indicado el ${url.port}. Para otros puertos, pega las cabeceras.`);
	}

	// «localhost.» (con punto final) es el mismo nombre que «localhost».
	const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '');
	if (hostname === '') return invalid('Falta el nombre de la web.');

	// El parser de URL ya normaliza formas como 2130706433 o 0x7f.1 a 127.0.0.1.
	const isIp = hostname.includes(':') || /^\d+\.\d+\.\d+\.\d+$/.test(hostname);
	if (isIp) {
		return isPublicIp(hostname)
			? { ok: true, url, hostname, isIp }
			: internal(`${hostname} es una dirección privada o reservada: no se puede analizar desde Internet.`);
	}
	if (!hostname.includes('.')) return internal(`«${hostname}» es un nombre de una sola parte, propio de una red interna.`);
	const suffix = INTERNAL_SUFFIXES.find((s) => hasSuffix(hostname, s));
	if (suffix) return internal(`Los nombres .${suffix} son de redes internas o están reservados: no existen en Internet.`);
	if (OWN_SUFFIXES.some((s) => hasSuffix(hostname, s))) {
		return {
			ok: false,
			code: 'DESTINO_BLOQUEADO',
			kind: 'propia',
			message: 'Los dominios de rohdev.es y de Vercel están bloqueados en este modo, para que la herramienta no se use contra sí misma.',
		};
	}
	return { ok: true, url, hostname, isIp };
}
