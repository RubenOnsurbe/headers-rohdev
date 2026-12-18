import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHandler } from '../fetch-headers.js';
import type { Transport } from './fetch-safe.js';
import { createRateLimiter } from './rate-limit.js';

const ORIGIN = 'https://headers.rohdev.es';
const transport: Transport = async () => ({ status: 200, httpVersion: '1.1', headers: [['Set-Cookie', 'a=secreto']], location: null, tls: null });
const deps = { resolver: async () => [{ address: '93.184.216.34', family: 4 }], transport };
const request = (body: unknown = { url: 'https://example.com/privada' }, init: RequestInit = {}) =>
	new Request(`${ORIGIN}/api/fetch-headers`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
		body: typeof body === 'string' ? body : JSON.stringify(body),
		...init,
	});
const run = async (req: Request, extra = {}) => {
	const res = await createHandler({ ...deps, ...extra })(req);
	const body = (await res.json()) as Record<string, any>;
	return { res, body, code: body.error?.code };
};

describe('POST /api/fetch-headers', () => {
	let log: ReturnType<typeof vi.spyOn>;
	beforeEach(() => {
		log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
	});
	afterEach(() => vi.restoreAllMocks());

	it('devuelve las cabeceras, sin valores de cookies y sin caché', async () => {
		const { res, body } = await run(request());
		expect(res.status).toBe(200);
		expect(res.headers.get('cache-control')).toBe('no-store');
		expect(res.headers.has('access-control-allow-origin')).toBe(false);
		expect(Object.keys(body).sort()).toEqual(['finalUrl', 'headers', 'httpVersion', 'redirects', 'status', 'timingMs', 'tls']);
		expect(body.headers).toEqual([['Set-Cookie', 'a=[oculto]']]);
	});
	it.each(['GET', 'PUT', 'DELETE', 'OPTIONS'])('rechaza el método %s', async (method) => {
		const { res, code } = await run(request(undefined, { method, body: undefined }));
		expect([res.status, code, res.headers.get('allow')]).toEqual([405, 'METODO_NO_PERMITIDO', 'POST']);
	});
	it.each([undefined, 'null', 'https://example.com', 'http://headers.rohdev.es', 'https://headers.rohdev.es.example.com'])('rechaza el origen %s', async (origin) => {
		const headers: Record<string, string> = { 'Content-Type': 'application/json' };
		if (origin) headers.Origin = origin;
		const { res, code } = await run(request(undefined, { headers }));
		expect([res.status, code]).toEqual([403, 'ORIGEN_NO_PERMITIDO']);
	});
	it.each(['text/plain', 'application/x-www-form-urlencoded', 'application/json-patch+json'])('rechaza el tipo %s', async (type) => {
		const { res } = await run(request(undefined, { headers: { 'Content-Type': type, Origin: ORIGIN } }));
		expect(res.status).toBe(415);
	});
	it('rechaza un cuerpo de más de 2 KB, aunque no declare su tamaño', async () => {
		const big = JSON.stringify({ url: `https://example.com/${'a'.repeat(2100)}` });
		expect((await run(request(big))).res.status).toBe(413);
		const headers = { 'Content-Type': 'application/json', Origin: ORIGIN, 'Content-Length': '10' };
		expect((await run(request(big, { headers }))).res.status).toBe(413);
	});
	it.each(['', '{', '[]', 'null', '{"url":1}', '{"url":"https://example.com","followRedirects":"si"}'])('rechaza el cuerpo %j', async (body) => {
		expect((await run(request(body))).res.status).toBe(400);
	});
	it('bloquea los destinos internos', async () => {
		const { res, code } = await run(request({ url: 'http://169.254.169.254/' }));
		expect([res.status, code]).toEqual([403, 'DESTINO_BLOQUEADO']);
	});
	it('limita las peticiones por IP', async () => {
		const handler = createHandler(deps);
		const from = (ip: string) => handler(request(undefined, { headers: { 'Content-Type': 'application/json', Origin: ORIGIN, 'X-Real-IP': ip } }));
		for (let i = 0; i < 10; i++) expect((await from('198.51.100.1')).status).toBe(200);
		const blocked = await from('198.51.100.1');
		expect([blocked.status, blocked.headers.get('retry-after')]).toEqual([429, '60']);
		expect((await from('198.51.100.2')).status).toBe(200);
	});
	it('un fallo inesperado no enseña detalles', async () => {
		const { res, body } = await run(request(), { allowRequest: () => { throw new Error('ruta/interna'); } });
		expect(res.status).toBe(500);
		expect(JSON.stringify(body)).not.toContain('ruta/interna');
	});
	it('el registro no lleva la URL ni la IP', async () => {
		await run(request());
		await run(request({ url: 'http://10.0.0.1/secreta' }));
		const lines = log.mock.calls.map((c: unknown[]) => c.join(' '));
		expect(lines).toHaveLength(2);
		for (const line of lines) expect(line).toMatch(/^resultado=[A-Z_]+ tiempo=\d+ms$/);
	});
});

describe('límite por IP', () => {
	it('10 por minuto y 100 al día', () => {
		const allow = createRateLimiter();
		let now = 0;
		let total = 0;
		for (let minute = 0; minute < 20; minute++, now += 60_000) for (let i = 0; i < 12; i++) if (allow('a', now)) total++;
		expect(total).toBe(100);
		expect(allow('a', 86_400_000)).toBe(true);
	});
});
