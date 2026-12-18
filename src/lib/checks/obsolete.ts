import { POINTS } from '../../data/scoring';
import type { ResponseContext } from '../response';
import { result, type Check } from './types';

const OBSOLETE: Record<string, string> = {
	'x-xss-protection': 'X-XSS-Protection activaba un filtro que ya no existe y que podía crear fallos nuevos. Quítala o ponla a 0.',
	'expect-ct': 'Expect-CT ya no hace falta: los navegadores exigen Certificate Transparency.',
	'public-key-pins': 'Public-Key-Pins se retiró porque podía dejar la web inaccesible.',
	'public-key-pins-report-only': 'Public-Key-Pins-Report-Only se retiró junto con Public-Key-Pins.',
	'feature-policy': 'Feature-Policy ahora se llama Permissions-Policy, con otra sintaxis.',
};

export function obsoleteHeaders(ctx: ResponseContext) {
	const seen = new Set<string>();
	return ctx.headers.filter((h) => {
		const name = h.name.toLowerCase();
		if (!Object.hasOwn(OBSOLETE, name) || seen.has(name)) return false;
		if (name === 'x-xss-protection' && /^\s*0/.test(h.value)) return false;
		seen.add(name);
		return true;
	});
}

export const obsolete: Check = (ctx) => {
	const found = obsoleteHeaders(ctx);
	const base = { id: 'obsolete' as const, title: 'Cabeceras obsoletas' };
	if (found.length === 0) return result({ ...base, status: 'ok', value: null, explanation: 'No hay cabeceras obsoletas.' });
	return result({
		...base,
		status: 'improvable',
		value: found.map((h) => `${h.name}: ${h.value}`).join(' · '),
		penalty: Math.min(found.length * POINTS.obsolete.each, POINTS.obsolete.cap),
		details: found.map((h) => OBSOLETE[h.name.toLowerCase()]),
		explanation: 'Los navegadores actuales las ignoran.',
		recommendation: `Quita ${found.map((h) => h.name).join(', ')}.`,
	});
};
