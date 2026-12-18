import { describe, expect, it } from 'vitest';
import type { FetchHeadersResponse } from '../../api/_lib/types';
import { analyze } from './analyze';
import { connectionFacts, httpsRedirect } from './connection';
import { parsePasted } from './parse-pasted';
import { buildReport, code } from './report';

const NOW = new Date('2026-12-18T09:00:00Z');
const response: FetchHeadersResponse = {
	finalUrl: 'https://www.example.com/',
	redirects: [{ url: 'http://example.com/', status: 301 }],
	status: 200,
	httpVersion: '1.1',
	headers: [],
	tls: { protocol: 'TLSv1.3', issuer: 'CA de prueba', validFrom: null, validTo: '2027-01-01T00:00:00Z', subjectAltNames: ['www.example.com'] },
	timingMs: 84,
};

describe('datos de la petición', () => {
	it('sabe si HTTP redirige a HTTPS', () => {
		expect(httpsRedirect(response)).toBe('si');
		expect(httpsRedirect({ ...response, finalUrl: 'http://www.example.com/' })).toBe('no');
		expect(httpsRedirect({ ...response, redirects: [] })).toBe('sin-comprobar');
	});
	it('avisa si el certificado caduca en menos de 30 días', () => {
		const expiry = (validTo: string) => connectionFacts({ ...response, tls: { ...response.tls!, validTo } }, NOW).find((f) => f.label === 'Caduca el');
		expect(expiry('2027-01-01T00:00:00Z')).toMatchObject({ status: 'improvable', note: 'Quedan 13 días.' });
		expect(expiry('2027-06-01T00:00:00Z')).toMatchObject({ status: 'ok' });
	});
	it('detecta un salto de HTTPS a HTTP', () => {
		const facts = connectionFacts({ ...response, redirects: [{ url: 'https://example.com/', status: 302 }], finalUrl: 'http://example.com/' }, NOW);
		expect(facts.find((f) => f.label === 'Redirecciones')).toMatchObject({ status: 'danger' });
	});
});

describe('informe', () => {
	it('incluye nota, petición y comprobaciones, sin valores de cookies', () => {
		const parsed = parsePasted('Set-Cookie: sid=secreto; Path=/\nX-Prueba: <script>alert(1)</script>');
		if (!parsed.ok) throw new Error(parsed.error);
		const text = buildReport({ analysis: analyze({ headers: parsed.value.headers, https: true }), response, origin: '' }, NOW);
		expect(text).toContain('Nota: **F**');
		expect(text).toContain('301 `http://example.com/`');
		expect(text).toContain('`X-Prueba: <script>alert(1)</script>`');
		expect(text).toContain('sid=[oculto]');
		expect(text).not.toContain('secreto');
	});
	it('los acentos graves de un valor no cierran el código', () => {
		expect(code('a`b')).toBe('`` a`b ``');
		expect(code('a\nb')).toBe('`a b`');
	});
	it('sin análisis, vacío', () => {
		expect(buildReport({ analysis: null, response: null, origin: '' }, NOW)).toBe('');
	});
});
