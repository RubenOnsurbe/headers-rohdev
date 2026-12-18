import { POINTS } from '../../data/scoring';
import type { ResponseContext } from '../response';
import { result, type Check } from './types';

const REVEALING = ['x-powered-by', 'x-aspnet-version', 'x-aspnetmvc-version', 'x-generator', 'x-powered-cms', 'x-php-version', 'liferay-portal', 'microsoftsharepointteamservices'];

/** Cabeceras que delatan tecnología o versión, en su orden y con su nombre original. */
export function revealingHeaders(ctx: ResponseContext) {
	return ctx.headers.filter((h) => {
		const name = h.name.toLowerCase();
		return REVEALING.includes(name) || (name === 'server' && /\d/.test(h.value));
	});
}

export const disclosure: Check = (ctx) => {
	const found = revealingHeaders(ctx);
	const base = { id: 'disclosure' as const, title: 'Revelación de información' };
	if (found.length === 0) return result({ ...base, status: 'ok', value: null, explanation: 'No hay cabeceras que indiquen versiones ni tecnologías del servidor.' });
	return result({
		...base,
		status: 'improvable',
		value: found.map((h) => `${h.name}: ${h.value}`).join(' · '),
		penalty: Math.min(found.length * POINTS.disclosure.each, POINTS.disclosure.cap),
		explanation: 'Indican qué software usas o su versión. No es un fallo por sí mismo, pero ayuda a buscar vulnerabilidades conocidas.',
		recommendation: `Quita ${found.map((h) => h.name).join(', ')}, o al menos el número de versión. Y mantén el software actualizado, que es lo que de verdad protege.`,
	});
};
