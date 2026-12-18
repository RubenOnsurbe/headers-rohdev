import { POINTS } from '../../data/scoring';
import { getJoined } from '../response';
import { result, type Check } from './types';

export const nosniff: Check = (ctx) => {
	const value = getJoined(ctx, 'X-Content-Type-Options');
	const base = { id: 'nosniff' as const, title: 'X-Content-Type-Options', max: POINTS.nosniff.max, value };
	// El navegador solo mira el primer valor.
	if (value?.split(',')[0].trim().toLowerCase() === 'nosniff') {
		return result({ ...base, status: 'ok', points: POINTS.nosniff.max, explanation: 'El navegador respeta el tipo de archivo que indicas y no intenta adivinarlo.' });
	}
	return result({
		...base,
		status: 'missing',
		explanation: value === null ? 'Sin ella, el navegador puede tratar como script un archivo que no lo es, por ejemplo uno subido por un usuario.' : 'El único valor válido es nosniff: con otro, el navegador la ignora.',
		recommendation: 'Envía X-Content-Type-Options: nosniff.',
	});
};
