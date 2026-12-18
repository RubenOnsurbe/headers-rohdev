import { POINTS } from '../../data/scoring';
import { getJoined } from '../response';
import { result, type Check } from './types';

/** Origen de prueba que recomendamos: .example no existe, así que si vuelve es un reflejo. */
export const PROBE_ORIGIN = 'https://prueba.example';

export const cors: Check = (ctx) => {
	const origin = getJoined(ctx, 'Access-Control-Allow-Origin');
	const credentials = getJoined(ctx, 'Access-Control-Allow-Credentials')?.toLowerCase() === 'true';
	const base = {
		id: 'cors' as const,
		title: 'CORS',
		value: origin === null ? null : `Access-Control-Allow-Origin: ${origin}${credentials ? ' · Access-Control-Allow-Credentials: true' : ''}`,
	};
	const recommendation = 'Permite solo los orígenes de una lista cerrada, y credenciales solo si hacen falta.';
	if (origin === null) return result({ ...base, status: 'ok', explanation: 'No hay permisos CORS: otras webs no pueden leer esta respuesta.' });

	const reflected = /^https?:\/\/([a-z0-9-]+\.)*example(:\d+)?$/i.test(origin);
	if (credentials && (origin === '*' || reflected)) {
		return result({
			...base,
			status: 'danger',
			penalty: POINTS.cors.credentials,
			explanation: reflected
				? 'El servidor acepta cualquier origen y además con credenciales: otra web podría leer datos de un usuario con la sesión abierta.'
				: 'Combina cualquier origen (*) con credenciales. Los navegadores lo rechazan, pero indica una configuración CORS sin control: si alguien lo «arregla» reflejando el origen, quedará abierta.',
			recommendation,
		});
	}
	if (reflected) return result({ ...base, status: 'danger', penalty: POINTS.cors.reflected, explanation: 'El servidor devuelve el origen de prueba tal cual: acepta a cualquiera.', recommendation });
	if (origin.toLowerCase() === 'null') {
		return result({ ...base, status: 'danger', penalty: POINTS.cors.nullOrigin, explanation: 'Permite el origen null, que cualquiera puede conseguir con un iframe aislado.', recommendation });
	}
	if (origin === '*') return result({ ...base, status: 'info', explanation: 'Cualquier web puede leer esta respuesta, sin credenciales. Es correcto en contenido público, no en datos privados.' });
	return result({
		...base,
		status: 'info',
		explanation: 'Permite un origen concreto. Con una sola respuesta no podemos saber si el servidor acepta cualquier origen.',
		recommendation: `Compruébalo con curl -sI -H "Origin: ${PROBE_ORIGIN}" y pega aquí el resultado: si devuelve ese origen, lo refleja todo.`,
	});
};
