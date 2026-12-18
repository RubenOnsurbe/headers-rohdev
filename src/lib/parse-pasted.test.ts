import { describe, expect, it } from 'vitest';
import * as f from './__fixtures__/pasted';
import { MAX_PASTE, parsePasted } from './parse-pasted';

const parse = (text: string) => {
	const r = parsePasted(text);
	if (!r.ok) throw new Error(r.error);
	return r.value;
};
const names = (text: string) => parse(text).headers.map((h) => h.name);
const value = (text: string, name: string) => parse(text).headers.find((h) => h.name.toLowerCase() === name)?.value;

describe('parsePasted', () => {
	it('curl -I, con cabeceras repetidas en su orden', () => {
		const r = parse(f.CURL);
		expect(r).toMatchObject({ format: 'curl', status: 200, httpVersion: '1.1', warnings: [] });
		expect(r.headers.map((h) => h.name)).toEqual(['Server', 'Strict-Transport-Security', 'Set-Cookie', 'Set-Cookie', 'Vary', 'Vary']);
	});
	it('curl -L: analiza la última respuesta y guarda las redirecciones', () => {
		const r = parse(f.CURL_REDIRECTS);
		expect(r.headers).toEqual([{ name: 'x-content-type-options', value: 'nosniff' }]);
		expect(r.previous).toEqual([{ status: 301, location: 'https://www.example.com/' }]);
		expect(r.warnings).toHaveLength(1);
	});
	it('curl -v: solo las líneas de la respuesta', () => {
		expect(names(f.CURL_VERBOSE)).toEqual(['X-Frame-Options']);
	});
	it('curl -i: descarta el cuerpo', () => {
		expect(names(f.CURL_WITH_BODY)).toEqual(['X-Frame-Options']);
	});
	it('herramientas de desarrollo: pares de líneas, en bruto y JSON', () => {
		expect(parse(f.CHROME_PAIRS)).toMatchObject({ status: 200 });
		expect(names(f.CHROME_PAIRS)).toEqual(['content-security-policy', 'x-content-type-options', 'server']);
		expect(value(f.CHROME_PAIRS, 'content-security-policy')).toBe("default-src 'self'");
		expect(parse(f.CHROME_RAW)).toMatchObject({ status: 200, headers: [{ name: 'x-frame-options', value: 'DENY' }] });
		expect(names(f.FIREFOX_JSON)).toEqual(['X-Frame-Options', 'set-cookie']);
	});
	it('PowerShell 7: quita las llaves y separa las cookies', () => {
		const r = parse(f.POWERSHELL_7);
		expect(r.format).toBe('powershell');
		expect(value(f.POWERSHELL_7, 'x-frame-options')).toBe('DENY');
		expect(r.headers.filter((h) => h.name === 'Set-Cookie').map((h) => h.value)).toEqual(['a=[oculto]; expires=Sat, 19 Dec 2026 09:00:00 GMT; path=/', 'b=[oculto]; Secure']);
	});
	it('PowerShell 5: avisa de los valores recortados', () => {
		const r = parse(f.POWERSHELL_5);
		expect(value(f.POWERSHELL_5, 'strict-transport-security')).toBe('max-age=31536000; includeSubDomains');
		expect(r.warnings[0]).toContain('Content-Security-Policy');
	});
	it('PowerShell en lista', () => {
		expect(parse(f.POWERSHELL_LIST).headers).toEqual([
			{ name: 'X-Frame-Options', value: 'SAMEORIGIN' },
			{ name: 'Referrer-Policy', value: 'no-referrer' },
		]);
	});
	it('lista simple, con líneas plegadas y saltos de Windows', () => {
		expect(value(f.SIMPLE, 'content-security-policy')).toBe("default-src 'self'; script-src 'self'");
		expect(names(f.SIMPLE.replace(/\n/g, '\r\n'))).toEqual(['X-Frame-Options', 'Content-Security-Policy', 'Referrer-Policy']);
	});
	it('nunca conserva valores de cookies ni credenciales', () => {
		for (const text of Object.values(f)) expect(JSON.stringify(parse(text))).not.toContain('secreto');
		expect(value('Cookie: a=secreto\nAuthorization: Bearer secreto', 'cookie')).toBe('[oculto]');
	});
	it('entradas vacías, sin cabeceras o demasiado grandes', () => {
		expect(parsePasted('  ').ok).toBe(false);
		expect(parsePasted('hola mundo').ok).toBe(false);
		expect(parsePasted('a'.repeat(MAX_PASTE + 1)).ok).toBe(false);
	});
	it('un <script> en un valor se queda como texto', () => {
		expect(value('X-Prueba: <script>alert(1)</script>', 'x-prueba')).toBe('<script>alert(1)</script>');
	});
});
