import { POINTS } from '../../data/scoring';
import { result, type Check } from './types';

export const transport: Check = (ctx) =>
	ctx.https
		? result({ id: 'transport', title: 'HTTPS', status: 'ok', value: 'https://', explanation: 'La respuesta llega cifrada.' })
		: result({
				id: 'transport',
				title: 'HTTPS',
				status: 'danger',
				value: 'http://',
				explanation: 'La respuesta llega por HTTP sin cifrar: cualquiera en la misma red puede leerla o cambiarla, cabeceras incluidas.',
				recommendation: 'Instala un certificado (Let’s Encrypt es gratis) y redirige todo el tráfico de HTTP a HTTPS con un 301.',
				penalty: POINTS.transport.http,
			});
