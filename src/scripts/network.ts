/**
 * Único punto del código que sale a la red, y solo a nuestra propia función.
 * La CSP lo refuerza con connect-src 'self'.
 */
import type { ErrorCode, FetchHeadersResponse } from '../../api/_lib/types';

const ENDPOINT = '/api/fetch-headers';
const TIMEOUT_MS = 12_000;

export type ApiResult = { ok: true; value: FetchHeadersResponse } | { ok: false; code: ErrorCode | 'SIN_CONEXION'; message: string };

const isPair = (h: unknown): h is [string, string] => Array.isArray(h) && h.length === 2 && typeof h[0] === 'string' && typeof h[1] === 'string';

function isResponse(data: any): data is FetchHeadersResponse {
	return (
		typeof data?.finalUrl === 'string' &&
		typeof data.status === 'number' &&
		typeof data.httpVersion === 'string' &&
		typeof data.timingMs === 'number' &&
		Array.isArray(data.headers) &&
		data.headers.every(isPair) &&
		Array.isArray(data.redirects) &&
		data.redirects.every((r: any) => typeof r?.url === 'string' && typeof r.status === 'number')
	);
}

const UNEXPECTED = 'El servidor ha dado una respuesta inesperada. Inténtalo de nuevo o usa «Pegar cabeceras».';

export async function requestHeaders(url: string, followRedirects: boolean, signal: AbortSignal): Promise<ApiResult> {
	let response: Response;
	let data: any = null;
	let expired = false;
	const request = new AbortController();
	const cancel = () => request.abort();
	signal.addEventListener('abort', cancel);
	const timer = window.setTimeout(() => {
		expired = true;
		cancel();
	}, TIMEOUT_MS);
	try {
		// No se indica `mode`: con 'same-origin' y Referrer-Policy: no-referrer, el navegador
		// enviaría «Origin: null» y la función rechazaría la petición.
		response = await window.fetch(ENDPOINT, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ url, followRedirects }),
			credentials: 'omit',
			cache: 'no-store',
			redirect: 'error',
			signal: request.signal,
		});
		data = await response.json().catch(() => null);
	} catch {
		if (expired) return { ok: false, code: 'TIEMPO_AGOTADO', message: 'El análisis ha tardado demasiado. Inténtalo de nuevo.' };
		return { ok: false, code: 'SIN_CONEXION', message: 'No hemos podido contactar con el servidor. Revisa tu conexión o usa «Pegar cabeceras», que funciona sin ella.' };
	} finally {
		window.clearTimeout(timer);
		signal.removeEventListener('abort', cancel);
	}
	// El cortafuegos de Vercel responde 429 sin JSON.
	if (response.status === 429) return { ok: false, code: 'LIMITE_ALCANZADO', message: data?.error?.message ?? 'Has hecho demasiados análisis seguidos. Espera unos minutos o usa «Pegar cabeceras».' };
	if (!response.ok) {
		const { code, message } = data?.error ?? {};
		return typeof code === 'string' && typeof message === 'string' ? { ok: false, code: code as ErrorCode, message } : { ok: false, code: 'ERROR_INTERNO', message: UNEXPECTED };
	}
	return isResponse(data) ? { ok: true, value: data } : { ok: false, code: 'RESPUESTA_INVALIDA', message: UNEXPECTED };
}
