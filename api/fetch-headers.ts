/**
 * POST /api/fetch-headers: pide una URL pública y devuelve solo sus cabeceras y datos de TLS.
 * No guarda nada. El registro solo lleva el código de resultado y el tiempo: nunca la URL ni la IP.
 */
import { fetchHeaders, type FetchDeps } from './_lib/fetch-safe.js';
import { createRateLimiter } from './_lib/rate-limit.js';
import { FetchError, type ErrorCode } from './_lib/types.js';

const ALLOWED_ORIGIN = 'https://headers.rohdev.es';
const MAX_BODY = 2048;

const STATUS: Record<ErrorCode, number> = {
	URL_INVALIDA: 400,
	DESTINO_BLOQUEADO: 403,
	ORIGEN_NO_PERMITIDO: 403,
	METODO_NO_PERMITIDO: 405,
	CUERPO_DEMASIADO_GRANDE: 413,
	TIPO_NO_ADMITIDO: 415,
	LIMITE_ALCANZADO: 429,
	ERROR_INTERNO: 500,
	DNS_ERROR: 502,
	TLS_ERROR: 502,
	CONEXION_FALLIDA: 502,
	RESPUESTA_INVALIDA: 502,
	DEMASIADAS_REDIRECCIONES: 502,
	TIEMPO_AGOTADO: 504,
};

const json = (body: unknown, status: number, extra: Record<string, string> = {}) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra },
	});

/** Lee el cuerpo sin pasar nunca del límite, diga lo que diga Content-Length. */
async function readBody(request: Request): Promise<string> {
	const tooBig = () => new FetchError('CUERPO_DEMASIADO_GRANDE', 'La petición es demasiado grande.');
	if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY) throw tooBig();
	if (!request.body) return '';
	const reader = request.body.getReader();
	const decoder = new TextDecoder();
	let size = 0;
	let text = '';
	for (;;) {
		const { done, value } = await reader.read();
		if (done) return text + decoder.decode();
		size += value.byteLength;
		if (size > MAX_BODY) {
			void reader.cancel().catch(() => undefined);
			throw tooBig();
		}
		text += decoder.decode(value, { stream: true });
	}
}

function parseBody(text: string): { url: string; followRedirects: boolean } {
	const invalid = () => new FetchError('URL_INVALIDA', 'La petición no es válida: falta la URL.');
	let data: unknown;
	try {
		data = JSON.parse(text);
	} catch {
		throw invalid();
	}
	if (typeof data !== 'object' || data === null || !('url' in data) || typeof data.url !== 'string') throw invalid();
	const follow = 'followRedirects' in data ? data.followRedirects : true;
	if (typeof follow !== 'boolean') throw invalid();
	return { url: data.url, followRedirects: follow };
}

/** Vercel pone la IP real en estas cabeceras y descarta las que envíe el cliente. */
const clientIp = (request: Request) => request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'desconocida';

export function createHandler(deps: FetchDeps & { allowRequest?: (ip: string) => boolean; devOrigin?: string } = {}) {
	const allowRequest = deps.allowRequest ?? createRateLimiter();

	return async (request: Request): Promise<Response> => {
		const start = Date.now();
		let outcome: string = 'OK';
		try {
			if (request.method !== 'POST') throw new FetchError('METODO_NO_PERMITIDO', 'Solo se admite POST.');
			const origin = request.headers.get('origin');
			if (origin !== ALLOWED_ORIGIN && (!deps.devOrigin || origin !== deps.devOrigin)) {
				throw new FetchError('ORIGEN_NO_PERMITIDO', 'Esta API solo se puede usar desde headers.rohdev.es.');
			}
			if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
				throw new FetchError('TIPO_NO_ADMITIDO', 'El cuerpo tiene que ser application/json.');
			}
			if (!allowRequest(clientIp(request))) throw new FetchError('LIMITE_ALCANZADO', 'Has hecho demasiados análisis seguidos. Espera un minuto, o usa «Pegar cabeceras», que no tiene límite.');
			const { url, followRedirects } = parseBody(await readBody(request));
			return json(await fetchHeaders(url, followRedirects, deps), 200);
		} catch (error) {
			const known = error instanceof FetchError ? error : new FetchError('ERROR_INTERNO', 'Algo ha fallado en el servidor. Inténtalo de nuevo o usa «Pegar cabeceras».');
			outcome = known.code;
			const extra: Record<string, string> = known.code === 'METODO_NO_PERMITIDO' ? { Allow: 'POST' } : known.code === 'LIMITE_ALCANZADO' ? { 'Retry-After': '60' } : {};
			return json({ error: { code: known.code, message: known.message } }, STATUS[known.code], extra);
		} finally {
			console.log(`resultado=${outcome} tiempo=${Date.now() - start}ms`);
		}
	};
}

export default { fetch: createHandler() };
