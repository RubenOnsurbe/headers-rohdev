import { POINTS } from '../../data/scoring';
import { analyzeCsp, findDirective, type Directive } from '../csp';
import { getJoined } from '../response';
import { result, type Check } from './types';

const isOpen = (sources: string[]) => sources.some((s) => /^(\*|https?:|https?:\/\/\*)$/i.test(s));

export const clickjacking: Check = (ctx) => {
	const base = { id: 'clickjacking' as const, title: 'Protección contra clickjacking', max: POINTS.clickjacking.max };
	const recommendation = "Añade frame-ancestors 'none' a la CSP (o 'self' si incrustas tus propias páginas) y, para navegadores antiguos, X-Frame-Options: DENY o SAMEORIGIN.";
	const xfo = getJoined(ctx, 'X-Frame-Options');
	const ancestors = analyzeCsp(ctx)
		.enforced.map((p) => findDirective(p.policy, 'frame-ancestors'))
		.filter((d): d is Directive => d !== null);

	// Si hay frame-ancestors, los navegadores actuales ignoran X-Frame-Options.
	if (ancestors.length > 0) {
		const value = ancestors.map((d) => `frame-ancestors ${d.sources.join(' ')}`.trim()).join(', ');
		if (ancestors.every((d) => isOpen(d.sources))) {
			return result({ ...base, status: 'improvable', value, explanation: 'frame-ancestors permite que cualquier web incruste la tuya, y además anula X-Frame-Options.', recommendation });
		}
		return result({ ...base, status: 'ok', value, points: POINTS.clickjacking.max, explanation: 'Decides qué webs pueden incrustar la tuya en un iframe.' });
	}
	if (xfo === null) {
		return result({
			...base,
			status: 'missing',
			value: null,
			explanation: 'Cualquier web puede incrustar la tuya en un iframe invisible y hacer que alguien pulse botones sin saberlo (clickjacking).',
			recommendation,
		});
	}
	const value = `X-Frame-Options: ${xfo}`;
	const options = [...new Set(xfo.split(',').map((v) => v.trim().toUpperCase()).filter(Boolean))];
	const valid = options.filter((v) => v === 'DENY' || v === 'SAMEORIGIN');
	if (options.length === 1 && valid.length === 1) {
		return result({ ...base, status: 'ok', value, points: POINTS.clickjacking.max, explanation: 'Evita que otras webs incrusten la tuya. La versión moderna es frame-ancestors, en la CSP.' });
	}
	if (valid.length > 0) {
		return result({
			...base,
			status: 'improvable',
			value,
			points: POINTS.clickjacking.conflicting,
			explanation: 'X-Frame-Options llega con varios valores distintos, y no todos los navegadores lo resuelven igual.',
			recommendation: 'Deja un solo valor. Suele pasar cuando la aplicación y el servidor la añaden a la vez.',
		});
	}
	return result({
		...base,
		status: 'missing',
		value,
		explanation: options.some((v) => v.startsWith('ALLOW-FROM')) ? 'ALLOW-FROM está obsoleto y los navegadores actuales lo ignoran: no protege.' : 'El valor no es válido: solo sirven DENY y SAMEORIGIN.',
		recommendation,
	});
};
