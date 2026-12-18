import { parseSetCookie } from '../cookies';
import { getAll, getJoined } from '../response';
import { result, type Check } from './types';

export const cache: Check = (ctx) => {
	const value = getJoined(ctx, 'Cache-Control');
	const base = { id: 'cache' as const, title: 'Cache-Control', value, status: 'info' as const };
	const session = getAll(ctx, 'Set-Cookie')
		.map(parseSetCookie)
		.some((c) => c.session);
	if (!session) return result({ ...base, explanation: 'Solo la revisamos cuando la respuesta crea una cookie de sesión, y aquí no hay ninguna.' });
	if (/\b(no-store|private)\b/i.test(value ?? '')) return result({ ...base, explanation: 'La respuesta crea una cookie de sesión y las cachés compartidas no la guardarán.' });
	return result({
		...base,
		explanation: 'La respuesta crea una cookie de sesión y no prohíbe que la guarde una caché compartida, como un proxy o una CDN.',
		recommendation: 'En páginas con datos de un usuario, envía Cache-Control: no-store o, al menos, private.',
	});
};
