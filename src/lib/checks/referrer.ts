import { POINTS } from '../../data/scoring';
import { getJoined } from '../response';
import { result, type Check } from './types';

const KNOWN = ['no-referrer', 'no-referrer-when-downgrade', 'same-origin', 'origin', 'strict-origin', 'origin-when-cross-origin', 'strict-origin-when-cross-origin', 'unsafe-url'];
const SAFE = ['no-referrer', 'same-origin', 'strict-origin', 'strict-origin-when-cross-origin'];

export const referrer: Check = (ctx) => {
	const value = getJoined(ctx, 'Referrer-Policy');
	const base = { id: 'referrer' as const, title: 'Referrer-Policy', max: POINTS.referrer.max, value };
	const recommendation = 'Envía Referrer-Policy: strict-origin-when-cross-origin, o no-referrer si no necesitas el dato.';
	// Con varios valores, cuenta el último que el navegador conoce.
	const policy = value
		?.split(',')
		.map((v) => v.trim().toLowerCase())
		.filter((v) => KNOWN.includes(v))
		.pop();

	if (!policy) {
		return result({
			...base,
			status: 'missing',
			explanation: value === null ? 'Dependes del valor por defecto de cada navegador para decidir cuánto de la URL se envía a otras webs.' : 'El valor no es válido, así que el navegador la ignora.',
			recommendation,
		});
	}
	if (SAFE.includes(policy)) {
		return result({ ...base, status: 'ok', points: POINTS.referrer.max, explanation: policy === 'no-referrer' ? 'Nunca se envía la página de origen.' : 'Otras webs no ven la ruta completa de la que viene el visitante.' });
	}
	if (policy === 'unsafe-url') {
		return result({ ...base, status: 'danger', explanation: 'unsafe-url envía la URL completa a cualquier web, incluso por HTTP: rutas, búsquedas y posibles tokens.', recommendation });
	}
	if (policy === 'no-referrer-when-downgrade') {
		return result({ ...base, status: 'improvable', points: POINTS.referrer.downgrade, explanation: 'Envía la URL completa, con su ruta y sus parámetros, a cualquier web con HTTPS.', recommendation });
	}
	return result({ ...base, status: 'improvable', points: POINTS.referrer.origin, explanation: 'Solo envía el dominio a otras webs, pero también cuando el destino es HTTP sin cifrar.', recommendation });
};
