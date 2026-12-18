import { describe, expect, it } from 'vitest';
import { EXAMPLES } from '../../data/examples';
import { analyze } from '../analyze';
import { parsePasted } from '../parse-pasted';
import type { Header } from '../response';
import { generate, PLATFORMS } from './index';
import { buildPlan, isEmpty, isSafeValue, STARTER_CSP } from './plan';

const planFor = (headers: Header[], mode?: 'enforce' | 'report-only') => buildPlan(analyze({ headers, https: true }), mode);
const example = (id: string) => {
	const r = parsePasted(EXAMPLES.find((e) => e.id === id)!.text);
	if (!r.ok) throw new Error(r.error);
	return r.value.headers;
};

/** Comprobador mínimo de XML bien formado: etiquetas equilibradas y atributos escapados. */
function assertXml(xml: string) {
	const body = xml.replace(/^<\?xml[^?]*\?>\s*/, '');
	const stack: string[] = [];
	const rest = body.replace(/<(\/?)([A-Za-z][\w.-]*)((?:\s+[\w:-]+="[^"<]*")*)\s*(\/?)>/g, (_, close, name, attrs: string, self) => {
		expect(attrs.replace(/&(amp|lt|gt|quot);/g, '')).not.toContain('&');
		if (close) expect(stack.pop()).toBe(name);
		else if (!self) stack.push(name);
		return '';
	});
	expect(stack).toEqual([]);
	expect(rest.trim()).toBe('');
}

describe('plan', () => {
	it('con todo bien no hay nada que corregir', () => {
		expect(isEmpty(planFor(example('buena')))).toBe(true);
	});
	it('aplicar lo generado sube la nota a A+', () => {
		const headers = planFor([], 'enforce').headers.map(({ name, value }) => ({ name, value }));
		expect(analyze({ headers, https: true }).score).toMatchObject({ grade: 'A+', total: 100 });
	});
	it('la CSP empieza en Report-Only', () => {
		const names = planFor([]).headers.map((h) => h.name);
		expect(names).toContain('Content-Security-Policy-Report-Only');
		expect(names).not.toContain('Content-Security-Policy');
		expect(names).toContain('X-Frame-Options');
	});
	it('completa la CSP que ya existe', () => {
		const csp = planFor(example('normal'), 'enforce').headers.find((h) => h.name === 'Content-Security-Policy');
		expect(csp).toMatchObject({ replaces: true });
		expect(csp?.value).toMatch(/^default-src 'self'; .*; object-src 'none'; base-uri 'self'; frame-ancestors 'self'$/);
	});
	it('no copia políticas con nonces ni valores que rompan el fragmento', () => {
		for (const value of ["script-src 'nonce-abc'", 'script-src "; add_header X 1; #', "script-src $http_cookie 'unsafe-inline'"]) {
			const plan = planFor([{ name: 'Content-Security-Policy', value }], 'enforce');
			expect(plan.headers.some((h) => h.name.startsWith('Content-Security-Policy'))).toBe(false);
		}
		const draft = planFor([{ name: 'Content-Security-Policy-Report-Only', value: 'img-src "x' }]);
		expect(draft.headers.find((h) => h.name.startsWith('Content-Security-Policy'))?.value).toBe(STARTER_CSP);
		expect(isSafeValue('a\nb')).toBe(false);
	});
});

describe('fragmentos', () => {
	const inputs: [string, Header[]][] = [
		['sin cabeceras', []],
		['normal', example('normal')],
		['sin protección', example('sin-proteccion')],
		['IIS', [{ name: 'X-AspNet-Version', value: '4.0.30319' }, { name: 'Server', value: 'Microsoft-IIS/10.0' }, { name: 'X-Powered-By', value: 'ASP.NET' }]],
	];
	it.each(inputs)('%s: JSON y XML válidos, con todas las cabeceras en cada servidor', (_, headers) => {
		const plan = planFor(headers);
		for (const { id } of PLATFORMS) {
			const { content } = generate(id, plan);
			for (const h of plan.headers) {
				expect(content).toContain(h.name);
				expect(content).toContain(h.value);
			}
		}
		const json = JSON.parse(generate('vercel', plan).content);
		expect(json.headers[0].headers).toHaveLength(plan.headers.length);
		assertXml(generate('iis', plan).content);
		// Nginx: cada directiva acaba en punto y coma.
		for (const line of generate('nginx', plan).content.split('\n')) expect(line).toMatch(/^$|^#|;$/);
		// Apache: el bloque se abre y se cierra, y cada línea es una directiva Header.
		const apache = generate('apache', plan).content.trim().split('\n');
		expect(apache[1]).toBe('<IfModule mod_headers.c>');
		expect(apache.at(-1)).toBe('</IfModule>');
		for (const line of apache.slice(2, -1)) expect(line).toMatch(/^ {2}Header (always )?(unset [\w-]+|set [\w-]+ "[^"]+")$/);
		// Netlify: ruta y cabeceras con sangría.
		expect(generate('netlify', plan).content).toMatch(/^\/\*\n( {2}[\w-]+: .+\n)+$/);
	});
	it('quita las cabeceras que revelan tecnología', () => {
		const plan = planFor(inputs[3][1]);
		expect(generate('iis', plan).content).toContain('<remove name="X-Powered-By" />');
		expect(generate('iis', plan).content).toContain('removeServerHeader="true"');
		expect(generate('iis', plan).content).toContain('enableVersionHeader="false"');
		expect(generate('nginx', plan).content).toContain('server_tokens off;');
		expect(generate('apache', plan).content).toContain('Header always unset X-Powered-By');
	});
});
