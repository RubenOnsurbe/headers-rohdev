import { describe, expect, it } from 'vitest';
import { EXAMPLES } from '../data/examples';
import { MAX_BASE } from '../data/scoring';
import vercel from '../../vercel.json';
import { analyze } from './analyze';
import { parsePasted } from './parse-pasted';
import type { Header } from './response';
import { scoreText } from './score';

const grade = (id: string) => {
	const parsed = parsePasted(EXAMPLES.find((e) => e.id === id)!.text);
	if (!parsed.ok) throw new Error(parsed.error);
	return analyze({ headers: parsed.value.headers, https: true }).score;
};

describe('nota', () => {
	it('los tres ejemplos son estables', () => {
		expect(grade('buena')).toMatchObject({ grade: 'A+', total: 105 });
		expect(grade('normal')).toMatchObject({ grade: 'C', total: 62 });
		expect(grade('sin-proteccion')).toMatchObject({ grade: 'F', total: 0 });
	});
	it('los puntos base suman 100', () => {
		expect(analyze({ headers: [], https: true }).checks.reduce((n, c) => n + c.max, 0)).toBe(MAX_BASE);
	});
	it('headers.rohdev.es saca A+ con su propio vercel.json', () => {
		const headers: Header[] = vercel.headers[0].headers.map((h) => ({ name: h.key, value: h.value }));
		const { score, checks } = analyze({ headers, https: true });
		expect(scoreText(score)).toBe('Nota A+, 105 de 100 puntos');
		expect(checks.filter((c) => c.status !== 'ok' && c.status !== 'info')).toEqual([]);
	});
	it('con algo en PELIGRO no pasa de B', () => {
		const headers = [...vercel.headers[0].headers.map((h) => ({ name: h.key, value: h.value })), { name: 'Access-Control-Allow-Origin', value: 'null' }];
		expect(analyze({ headers, https: true }).score).toMatchObject({ capped: true, total: 89, grade: 'B' });
	});
	it('sin cabeceras, F', () => {
		expect(analyze({ headers: [], https: true }).score).toMatchObject({ grade: 'F', total: 0 });
	});
});
