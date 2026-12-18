import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchHeaders, LIMITS, mapNetworkError, requestOnce, USER_AGENT, type RawResponse, type Transport } from './fetch-safe.js';
import { pinnedLookup, resolvePublic, type Resolver } from './safe-lookup.js';

const PUBLIC = '93.184.216.34';
const resolver = (table: Record<string, string[]> = {}): Resolver => async (name) => (table[name] ?? [PUBLIC]).map((address) => ({ address, family: address.includes(':') ? 6 : 4 }));
const reply = (extra: Partial<RawResponse> = {}): RawResponse => ({ status: 200, httpVersion: '1.1', headers: [], location: null, tls: null, ...extra });
const redirectTo = (location: string, status = 302) => reply({ status, location });
const code = (promise: Promise<unknown>) => promise.then(() => 'OK', (e) => e.code);

describe('resolución DNS', () => {
	it.each(['127.0.0.1', '10.0.0.1', '169.254.169.254', '::1', 'fd00::1', '::ffff:127.0.0.1', '0.0.0.0'])('rechaza un nombre que resuelve a %s', async (ip) => {
		const transport = vi.fn<Transport>();
		expect(await code(fetchHeaders('https://example.com/', true, { resolver: resolver({ 'example.com': [ip] }), transport }))).toBe('DESTINO_BLOQUEADO');
		expect(transport).not.toHaveBeenCalled();
	});
	it('rechaza si una sola de varias IPs es privada', async () => {
		for (const ips of [[PUBLIC, '10.0.0.1'], ['10.0.0.1', PUBLIC], [PUBLIC, 'fd00::1']]) {
			expect(await code(resolvePublic('example.com', false, resolver({ 'example.com': ips })))).toBe('DESTINO_BLOQUEADO');
		}
	});
	it('fallo de DNS o sin direcciones → DNS_ERROR', async () => {
		expect(await code(resolvePublic('example.com', false, () => Promise.reject(new Error('ENOTFOUND'))))).toBe('DNS_ERROR');
		expect(await code(resolvePublic('example.com', false, async () => []))).toBe('DNS_ERROR');
	});
	it('una IP literal se vuelve a comprobar y no se resuelve', async () => {
		const spy = vi.fn(resolver());
		expect(await resolvePublic('8.8.8.8', true, spy)).toEqual({ address: '8.8.8.8', family: 4 });
		expect(await code(resolvePublic('10.0.0.1', true, spy))).toBe('DESTINO_BLOQUEADO');
		expect(spy).not.toHaveBeenCalled();
	});
	it('el lookup fijado devuelve siempre la IP validada, pregunten por lo que pregunten', () => {
		const lookup = pinnedLookup({ address: PUBLIC, family: 4 });
		const cb = vi.fn();
		lookup('otro.example', {}, cb);
		lookup('otro.example', { all: true }, cb);
		expect(cb.mock.calls).toEqual([[null, PUBLIC, 4], [null, [{ address: PUBLIC, family: 4 }]]]);
	});
});

describe('fetchHeaders', () => {
	it('conecta a la IP validada y resuelve una sola vez por salto (DNS rebinding)', async () => {
		let calls = 0;
		const rebinding: Resolver = async () => [{ address: calls++ === 0 ? PUBLIC : '127.0.0.1', family: 4 }];
		const transport = vi.fn<Transport>(async () => reply());
		await fetchHeaders('https://example.com/', true, { resolver: rebinding, transport });
		expect(calls).toBe(1);
		expect(transport.mock.calls[0][1]).toEqual({ address: PUBLIC, family: 4 });
	});
	it('sigue redirecciones y las anota', async () => {
		const transport: Transport = async (url) => (url.protocol === 'http:' ? redirectTo('https://www.example.com/inicio#x', 301) : reply({ headers: [['X-Frame-Options', 'DENY']] }));
		const r = await fetchHeaders('http://example.com/', true, { resolver: resolver(), transport });
		expect(r).toMatchObject({ finalUrl: 'https://www.example.com/inicio', redirects: [{ url: 'http://example.com/', status: 301 }], status: 200 });
	});
	it('no las sigue si no se pide', async () => {
		const r = await fetchHeaders('http://example.com/', false, { resolver: resolver(), transport: async () => redirectTo('https://example.com/') });
		expect(r).toMatchObject({ status: 302, redirects: [] });
	});
	it.each(['http://10.0.0.1/', 'http://169.254.169.254/latest/meta-data/', '//localhost/', 'http://interna.example.com/', 'https://headers.rohdev.es/api/fetch-headers'])('bloquea una redirección hacia %s', async (location) => {
		const transport = vi.fn<Transport>(async () => redirectTo(location));
		expect(await code(fetchHeaders('https://example.com/', true, { resolver: resolver({ 'interna.example.com': ['10.0.0.5'] }), transport }))).toBe('DESTINO_BLOQUEADO');
		expect(transport).toHaveBeenCalledTimes(1);
	});
	it.each(['file:///etc/passwd', 'http://example.com:22/', 'https://a:b@example.com/'])('rechaza una redirección hacia %s', async (location) => {
		expect(await code(fetchHeaders('https://example.com/', true, { resolver: resolver(), transport: async () => redirectTo(location) }))).toBe('URL_INVALIDA');
	});
	it('5 redirecciones sí, 6 no', async () => {
		const chain = (n: number): Transport => {
			let i = 0;
			return async () => (i++ < n ? redirectTo(`/${i}`) : reply());
		};
		expect((await fetchHeaders('https://example.com/', true, { resolver: resolver(), transport: chain(5) })).redirects).toHaveLength(5);
		expect(await code(fetchHeaders('https://example.com/', true, { resolver: resolver(), transport: chain(6) }))).toBe('DEMASIADAS_REDIRECCIONES');
	});
	it('tiempo agotado, en el DNS o en la petición', async () => {
		const never = () => new Promise<never>(() => undefined);
		expect(await code(fetchHeaders('https://example.com/', true, { resolver: never, totalMs: 20 }))).toBe('TIEMPO_AGOTADO');
		expect(await code(fetchHeaders('https://example.com/', true, { resolver: resolver(), transport: never, totalMs: 20 }))).toBe('TIEMPO_AGOTADO');
	});
	it('oculta los valores de las cookies', async () => {
		const transport: Transport = async () => reply({ headers: [['Set-Cookie', 'a=secreto; Path=/'], ['set-cookie', 'secreto']] });
		expect(JSON.stringify(await fetchHeaders('https://example.com/', true, { resolver: resolver(), transport }))).not.toContain('secreto');
	});
});

describe('errores de red', () => {
	it.each([
		['CERT_HAS_EXPIRED', 'TLS_ERROR'],
		['ERR_TLS_CERT_ALTNAME_INVALID', 'TLS_ERROR'],
		['DEPTH_ZERO_SELF_SIGNED_CERT', 'TLS_ERROR'],
		['EPROTO', 'TLS_ERROR'],
		['ETIMEDOUT', 'TIEMPO_AGOTADO'],
		['HPE_HEADER_OVERFLOW', 'RESPUESTA_INVALIDA'],
		['ECONNREFUSED', 'CONEXION_FALLIDA'],
	])('%s → %s, sin el mensaje original', (nodeCode, expected) => {
		const mapped = mapNetworkError(Object.assign(new Error('detalle interno'), { code: nodeCode }));
		expect(mapped.code).toBe(expected);
		expect(mapped.message).not.toContain('detalle interno');
	});
});

/** Petición real, pero solo contra un servidor propio en 127.0.0.1: no sale a la red. */
describe('requestOnce (servidor local)', () => {
	let server: http.Server;
	afterEach(() => {
		server.closeAllConnections();
		server.close();
	});
	const listen = async (handler: http.RequestListener) => {
		server = http.createServer(handler);
		await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
		return new URL(`http://nombre-que-no-existe.example:${(server.address() as AddressInfo).port}/ruta?a=1`);
	};
	const local = { address: '127.0.0.1', family: 4 } as const;

	it('conecta a la IP fijada con el Host original y una petición mínima', async () => {
		let seen: http.IncomingMessage | undefined;
		const url = await listen((req, res) => {
			seen = req;
			res.setHeader('X-Prueba', 'si');
			res.writeHead(206);
			res.end('x');
		});
		const r = await requestOnce(url, local, Date.now() + 2000);
		expect(r).toMatchObject({ status: 206, httpVersion: '1.1', tls: null });
		expect(r.headers).toContainEqual(['X-Prueba', 'si']);
		expect(seen).toMatchObject({ method: 'GET', url: '/ruta?a=1' });
		expect(seen!.headers).toEqual({ host: url.host, 'user-agent': USER_AGENT, accept: '*/*', 'accept-encoding': 'identity', range: 'bytes=0-0', connection: 'close' });
	});
	it('no espera al cuerpo: corta al tener las cabeceras', async () => {
		let closed!: () => void;
		const disconnected = new Promise<void>((done) => (closed = done));
		const url = await listen((_req, res) => {
			res.on('close', closed);
			res.write('un cuerpo que no termina nunca');
		});
		expect((await requestOnce(url, local, Date.now() + 2000)).status).toBe(200);
		await disconnected;
	});
	it('corta si el servidor no contesta', async () => {
		const url = await listen(() => undefined);
		expect(await code(requestOnce(url, local, Date.now() + 50))).toBe('TIEMPO_AGOTADO');
	});
	it('rechaza más de 32 KB de cabeceras', async () => {
		const url = await listen((_req, res) => {
			for (let i = 0; i < 10; i++) res.setHeader(`X-Grande-${i}`, 'a'.repeat(LIMITS.headerBytes / 8));
			res.end();
		});
		expect(await code(requestOnce(url, local, Date.now() + 2000))).toBe('RESPUESTA_INVALIDA');
	});
});
