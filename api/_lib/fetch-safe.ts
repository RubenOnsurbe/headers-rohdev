/**
 * Petición a una URL elegida por cualquiera, con todas las protecciones contra SSRF.
 * Cada salto (la URL inicial y cada redirección) pasa por lo mismo:
 * validar la URL → resolver y comprobar todas las IPs → conectar a la IP comprobada.
 * Solo módulos nativos de Node.
 */
import http from 'node:http';
import https from 'node:https';
import { isIP } from 'node:net';
import type { TLSSocket } from 'node:tls';
import { redactHeaders } from './redact.js';
import { pinnedLookup, resolvePublic, type Address, type Resolver } from './safe-lookup.js';
import { FetchError, type FetchHeadersResponse, type Redirect, type TlsInfo } from './types.js';
import { validateUrl } from './validate-url.js';

export const USER_AGENT = 'rohdev-headers/1.0 (+https://headers.rohdev.es/uso-aceptable)';
export const MAX_REDIRECTS = 5;
export const LIMITS = { connectMs: 5_000, totalMs: 8_000, headerBytes: 32 * 1024 };

const REDIRECT_STATUS = new Set([301, 302, 303, 307, 308]);
const MAX_ALT_NAMES = 100;

export interface RawResponse {
	status: number;
	httpVersion: string;
	headers: [string, string][];
	location: string | null;
	tls: TlsInfo | null;
}

export type Transport = (url: URL, address: Address, deadline: number) => Promise<RawResponse>;

const timedOut = () => new FetchError('TIEMPO_AGOTADO', 'La web ha tardado demasiado en responder.');

/** Corta una promesa que no se puede cancelar (la resolución DNS) al llegar al límite. */
function withDeadline<T>(promise: Promise<T>, deadline: number): Promise<T> {
	return new Promise<T>((resolve, reject) => {
		const timer = setTimeout(() => reject(timedOut()), Math.max(0, deadline - Date.now()));
		promise.then(resolve, reject).finally(() => clearTimeout(timer));
	});
}

const TLS_REASONS: Record<string, string> = {
	CERT_HAS_EXPIRED: 'El certificado ha caducado.',
	CERT_NOT_YET_VALID: 'El certificado todavía no es válido.',
	ERR_TLS_CERT_ALTNAME_INVALID: 'El certificado no corresponde a este nombre.',
	DEPTH_ZERO_SELF_SIGNED_CERT: 'El certificado es autofirmado.',
	SELF_SIGNED_CERT_IN_CHAIN: 'La cadena incluye un certificado autofirmado: la autoridad no es de confianza.',
	UNABLE_TO_VERIFY_LEAF_SIGNATURE: 'Falta un certificado intermedio en el servidor.',
	UNABLE_TO_GET_ISSUER_CERT: 'Falta un certificado intermedio en el servidor.',
	UNABLE_TO_GET_ISSUER_CERT_LOCALLY: 'La autoridad del certificado no es de confianza o falta un certificado intermedio.',
	CERT_REVOKED: 'El certificado está revocado.',
};

/** Error de red de Node → error propio. Nunca se devuelve el mensaje original. */
export function mapNetworkError(error: unknown): FetchError {
	if (error instanceof FetchError) return error;
	const code = error instanceof Error && 'code' in error ? String(error.code) : '';
	if (code in TLS_REASONS) return new FetchError('TLS_ERROR', `${TLS_REASONS[code]} Los navegadores también avisan de este problema.`);
	if (code === 'EPROTO' || code.startsWith('ERR_SSL') || code.startsWith('ERR_TLS')) return new FetchError('TLS_ERROR', 'No hemos podido establecer una conexión TLS segura con la web.');
	if (code === 'ETIMEDOUT') return timedOut();
	if (code === 'HPE_HEADER_OVERFLOW') return new FetchError('RESPUESTA_INVALIDA', 'Las cabeceras de la web ocupan más de 32 KB.');
	if (code.startsWith('HPE_')) return new FetchError('RESPUESTA_INVALIDA', 'La web no ha respondido con HTTP válido.');
	return new FetchError('CONEXION_FALLIDA', 'No hemos podido conectar con la web: la ha rechazado o ha cortado la conexión.');
}

function readTls(socket: TLSSocket): TlsInfo {
	const cert = socket.getPeerCertificate();
	const iso = (text: string | undefined) => {
		const date = text ? new Date(text) : null;
		return date && !Number.isNaN(date.getTime()) ? date.toISOString() : null;
	};
	// Un campo repetido llega como lista, aunque los tipos digan que es texto.
	const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? null;
	const organization = first(cert.issuer?.O);
	const common = first(cert.issuer?.CN);
	return {
		protocol: socket.getProtocol(),
		issuer: organization && common && organization !== common ? `${organization} (${common})` : (organization ?? common),
		validFrom: iso(cert.valid_from),
		validTo: iso(cert.valid_to),
		subjectAltNames: (cert.subjectaltname ?? '')
			.split(', ')
			.filter((name) => name.startsWith('DNS:'))
			.map((name) => name.slice(4))
			.slice(0, MAX_ALT_NAMES),
	};
}

/** Una petición, a la IP indicada. No sigue redirecciones ni lee el cuerpo. */
export const requestOnce: Transport = (url, address, deadline) =>
	new Promise<RawResponse>((resolve, reject) => {
		const secure = url.protocol === 'https:';
		const hostname = url.hostname.replace(/^\[|\]$/g, '');
		const options: https.RequestOptions = {
			method: 'GET',
			// Si el host es una IP, Node no llama a `lookup`: se conecta a la misma que se ha validado.
			host: isIP(hostname) ? address.address : hostname,
			port: url.port || (secure ? 443 : 80),
			path: `${url.pathname}${url.search}`,
			lookup: pinnedLookup(address),
			family: address.family,
			// Conexión propia de un solo uso: nunca se reutiliza un socket abierto para otro destino.
			agent: false,
			maxHeaderSize: LIMITS.headerBytes,
			setHost: false,
			headers: {
				Host: url.host,
				'User-Agent': USER_AGENT,
				Accept: '*/*',
				'Accept-Encoding': 'identity',
				Range: 'bytes=0-0',
				Connection: 'close',
			},
		};
		if (secure) {
			options.rejectUnauthorized = true;
			// SNI con el nombre original (no se admite con una IP).
			options.servername = isIP(hostname) ? '' : hostname.replace(/\.+$/, '');
		}

		let settled = false;
		const finish = (action: () => void) => {
			if (settled) return;
			settled = true;
			clearTimeout(connectTimer);
			clearTimeout(totalTimer);
			// Se corta aquí: el cuerpo no se llega a leer.
			request.destroy();
			action();
		};
		const fail = (error: unknown) => finish(() => reject(mapNetworkError(error)));

		const request = (secure ? https : http).request(options);
		const remaining = Math.max(0, deadline - Date.now());
		const totalTimer = setTimeout(() => fail(timedOut()), remaining);
		const connectTimer = setTimeout(() => fail(timedOut()), Math.min(LIMITS.connectMs, remaining));

		request.on('socket', (socket) => {
			socket.once(secure ? 'secureConnect' : 'connect', () => clearTimeout(connectTimer));
		});
		request.on('response', (response) => {
			const headers: [string, string][] = [];
			for (let i = 0; i + 1 < response.rawHeaders.length; i += 2) headers.push([response.rawHeaders[i], response.rawHeaders[i + 1]]);
			const raw: RawResponse = {
				status: response.statusCode ?? 0,
				httpVersion: response.httpVersion,
				headers,
				location: response.headers.location ?? null,
				tls: secure ? readTls(response.socket as TLSSocket) : null,
			};
			finish(() => resolve(raw));
		});
		// Un servidor puede responder 101 sin que se lo pidamos: no es una respuesta válida.
		request.on('upgrade', (_response, socket) => {
			socket.destroy();
			fail(new FetchError('RESPUESTA_INVALIDA', 'La web no ha respondido con HTTP válido.'));
		});
		// Sigue activo después de terminar: al destruir el socket pueden llegar errores tardíos.
		request.on('error', fail);
		request.end();
	});

export interface FetchDeps {
	resolver?: Resolver;
	transport?: Transport;
	totalMs?: number;
}

export async function fetchHeaders(input: string, followRedirects: boolean, deps: FetchDeps = {}): Promise<FetchHeadersResponse> {
	const transport = deps.transport ?? requestOnce;
	const start = Date.now();
	const deadline = start + (deps.totalMs ?? LIMITS.totalMs);
	const redirects: Redirect[] = [];
	let target = input;

	for (;;) {
		const check = validateUrl(target);
		if (!check.ok) {
			const prefix = redirects.length ? 'La web redirige a una dirección que no podemos visitar. ' : '';
			throw new FetchError(check.code, prefix + check.message);
		}
		const { url, hostname, isIp } = check;
		url.hash = '';
		const address = await withDeadline(resolvePublic(hostname, isIp, deps.resolver), deadline);
		const response = await withDeadline(transport(url, address, deadline), deadline);

		if (followRedirects && REDIRECT_STATUS.has(response.status) && response.location) {
			if (redirects.length >= MAX_REDIRECTS) throw new FetchError('DEMASIADAS_REDIRECCIONES', `La web redirige más de ${MAX_REDIRECTS} veces. Puede haber un bucle.`);
			redirects.push({ url: url.href, status: response.status });
			try {
				target = new URL(response.location, url).href;
			} catch {
				throw new FetchError('RESPUESTA_INVALIDA', 'La web redirige a una dirección que no es válida.');
			}
			continue;
		}

		return {
			finalUrl: url.href,
			redirects,
			status: response.status,
			httpVersion: response.httpVersion,
			headers: redactHeaders(response.headers),
			tls: response.tls,
			timingMs: Date.now() - start,
		};
	}
}
