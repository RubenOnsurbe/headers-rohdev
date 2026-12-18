import { POINTS } from '../../data/scoring';
import { getAll } from '../response';
import { result, type Check } from './types';

export const SIX_MONTHS = 15_552_000;
export const ONE_YEAR = 31_536_000;

export interface Hsts {
	maxAge: number | null;
	includeSubDomains: boolean;
	preload: boolean;
}

export function parseHsts(value: string): Hsts {
	const parts = value.split(';').map((p) => p.trim().toLowerCase());
	const age = parts.map((p) => p.match(/^max-age\s*=\s*"?(\d+)"?$/)).find(Boolean);
	return { maxAge: age ? Number(age[1]) : null, includeSubDomains: parts.includes('includesubdomains'), preload: parts.includes('preload') };
}

const days = (seconds: number) => {
	const d = Math.round(seconds / 86_400);
	return d === 1 ? '1 día' : `${d.toLocaleString('es-ES')} días`;
};

export const hsts: Check = (ctx) => {
	const base = { id: 'hsts' as const, title: 'Strict-Transport-Security', max: POINTS.hsts.max };
	const values = getAll(ctx, 'Strict-Transport-Security');
	// Si llega repetida, el navegador solo lee la primera.
	const value = values[0] ?? null;
	const recommendation = 'Envía Strict-Transport-Security: max-age=31536000; includeSubDomains. Antes, comprueba que todos tus subdominios funcionan con HTTPS.';

	if (!ctx.https) {
		return result({
			...base,
			status: 'missing',
			value,
			explanation: value === null ? 'No está, y por HTTP tampoco serviría: los navegadores solo la aceptan por HTTPS.' : 'Está, pero los navegadores la ignoran porque la respuesta llega por HTTP.',
			recommendation: 'Sirve la web por HTTPS y envía esta cabecera en esa respuesta.',
		});
	}
	if (value === null) {
		return result({
			...base,
			status: 'missing',
			value,
			explanation: 'Sin ella, la primera visita puede ir por HTTP sin cifrar, y alguien en la misma red podría interceptarla.',
			recommendation,
		});
	}
	const parsed = parseHsts(value);
	if (parsed.maxAge === null) {
		return result({ ...base, status: 'missing', value, explanation: 'No tiene un max-age válido, así que los navegadores la ignoran.', recommendation });
	}
	if (parsed.maxAge === 0) {
		return result({ ...base, status: 'danger', value, explanation: 'max-age=0 desactiva HSTS: los navegadores olvidan que esta web solo debe usar HTTPS.', recommendation });
	}
	const long = parsed.maxAge >= SIX_MONTHS;
	const points = (long ? POINTS.hsts.long : POINTS.hsts.short) + (parsed.includeSubDomains ? POINTS.hsts.subdomains : 0);
	const preloadReady = parsed.preload && parsed.includeSubDomains && parsed.maxAge >= ONE_YEAR;
	const details: string[] = [];
	if (values.length > 1) details.push('La cabecera llega repetida: solo cuenta la primera.');
	if (parsed.preload && !preloadReady) details.push('Lleva preload, pero para entrar en la lista hace falta includeSubDomains y un max-age de al menos 1 año.');
	if (!long) {
		return result({ ...base, status: 'improvable', value, points, details, explanation: `Los navegadores recuerdan usar HTTPS solo ${days(parsed.maxAge)}. Lo recomendable son al menos 6 meses.`, recommendation });
	}
	if (!parsed.includeSubDomains) {
		return result({ ...base, status: 'improvable', value, points, details, explanation: `Los navegadores usarán siempre HTTPS durante ${days(parsed.maxAge)}, pero los subdominios quedan fuera.`, recommendation });
	}
	return result({
		...base,
		status: 'ok',
		value,
		points,
		details,
		bonus: preloadReady ? POINTS.hsts.preload : 0,
		explanation: `Los navegadores usarán siempre HTTPS durante ${days(parsed.maxAge)}, también en los subdominios.${preloadReady ? ' Cumple los requisitos de la lista de precarga.' : ''}`,
	});
};
