import { describe, expect, it } from 'vitest';
import { analyzeCsp, parsePolicies } from './csp';

const csp = (...values: string[]) => analyzeCsp({ https: true, headers: values.map((value) => ({ name: 'Content-Security-Policy', value })) });
const ids = (...values: string[]) => csp(...values).effective.map((i) => i.id);
const STRICT = "default-src 'none'; script-src 'self'; base-uri 'none'; frame-ancestors 'none'";

describe('CSP', () => {
	it('una política estricta no tiene avisos', () => {
		expect(ids(STRICT)).toEqual([]);
	});
	it("'unsafe-inline' y 'unsafe-eval' en scripts", () => {
		expect(ids("default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'")).toEqual(expect.arrayContaining(['inline-script', 'eval-script']));
	});
	it("script-src hereda 'unsafe-inline' de default-src", () => {
		expect(ids("default-src 'self' 'unsafe-inline'")).toContain('inline-script');
	});
	it("un nonce o un hash anulan 'unsafe-inline'", () => {
		expect(ids("script-src 'unsafe-inline' 'nonce-abc'")).not.toContain('inline-script');
		expect(ids("script-src 'unsafe-inline' 'sha256-abc='")).not.toContain('inline-script');
	});
	it.each(['*', 'https:', 'http:', 'data:', 'https://*'])('comodín %s en scripts', (source) => {
		expect(ids(`default-src 'self'; script-src ${source}`)).toContain('wildcard-script');
	});
	it("'strict-dynamic' con nonce ignora los comodines y da bonificación", () => {
		const r = csp("script-src 'strict-dynamic' 'nonce-abc' https: 'unsafe-inline'; object-src 'none'; base-uri 'none'; default-src 'self'");
		expect(r.strictDynamic).toBe(true);
		expect(r.effective.map((i) => i.id)).toEqual(['frame-ancestors']);
		expect(csp("script-src 'strict-dynamic'").strictDynamic).toBe(false);
	});
	it('faltan default-src, object-src, base-uri y frame-ancestors', () => {
		expect(ids("script-src 'self'")).toEqual(['no-default-src', 'object-src', 'base-uri', 'frame-ancestors']);
		expect(ids("default-src 'self'")).toContain('object-src');
		expect(ids("default-src 'none'")).not.toContain('object-src');
	});
	it('sin script-src ni default-src no controla los scripts', () => {
		expect(ids('upgrade-insecure-requests')).toContain('no-script-control');
	});
	it('CDN abiertos: el dominio exacto y los comodines de servicios compartidos', () => {
		expect(ids("default-src 'self'; script-src https://cdn.jsdelivr.net")).toContain('cdn');
		expect(ids("default-src 'self'; script-src *.cloudfront.net")).toContain('cdn');
		expect(ids("default-src 'self'; script-src d111.cloudfront.net")).not.toContain('cdn');
		expect(ids("default-src 'self'; script-src https://cdn.example.com")).not.toContain('cdn');
	});
	it('Report-Only se analiza aparte y no cuenta como aplicada', () => {
		const r = analyzeCsp({ https: true, headers: [{ name: 'content-security-policy-report-only', value: "script-src 'unsafe-inline'" }] });
		expect(r.enforced).toHaveLength(0);
		expect(r.effective).toHaveLength(0);
		expect(r.reportOnly[0].issues.map((i) => i.id)).toContain('inline-script');
	});
	it('varias políticas: gana la más restrictiva, en cabeceras o separadas por comas', () => {
		expect(ids("script-src 'unsafe-inline'", STRICT)).toEqual([]);
		expect(ids(`script-src 'unsafe-inline', ${STRICT}`)).toEqual([]);
		expect(ids("script-src 'unsafe-inline'", "default-src 'unsafe-inline'")).toContain('inline-script');
	});
	it('errores de escritura: repetidas, desconocidas y sin comillas', () => {
		expect(parsePolicies("img-src a.example.com; IMG-SRC *")[0]).toMatchObject({ duplicated: ['img-src'], directives: [{ name: 'img-src', sources: ['a.example.com'] }] });
		const messages = csp(`${STRICT}; scrip-src 'self'; img-src self; font-src 'none' 'self'`).effective.map((i) => i.message).join('\n');
		expect(messages).toContain('scrip-src');
		expect(messages).toContain('comillas');
		expect(messages).toContain("mezcla 'none'");
	});
});
