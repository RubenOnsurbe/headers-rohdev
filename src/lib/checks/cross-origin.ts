import { POINTS } from '../../data/scoring';
import { getJoined, type ResponseContext } from '../response';
import { result, type Check } from './types';

/** Valor y su versión sin parámetros («same-origin; report-to="x"» → «same-origin»). */
const read = (ctx: ResponseContext, name: string) => {
	const value = getJoined(ctx, name);
	return { value, token: value?.split(/[;,]/)[0].trim().toLowerCase() ?? null };
};

export const coop: Check = (ctx) => {
	const { value, token } = read(ctx, 'Cross-Origin-Opener-Policy');
	const base = { id: 'coop' as const, title: 'Cross-Origin-Opener-Policy', max: POINTS.coop.max, value };
	const recommendation = 'Envía Cross-Origin-Opener-Policy: same-origin. Si abres ventanas de pago o de inicio de sesión de terceros, usa same-origin-allow-popups.';
	if (token === 'same-origin') return result({ ...base, status: 'ok', points: POINTS.coop.max, explanation: 'Otras webs no pueden controlar tu ventana aunque la hayan abierto ellas.' });
	if (token === 'same-origin-allow-popups' || token === 'noopener-allow-popups') {
		return result({ ...base, status: 'ok', points: POINTS.coop.popups, explanation: 'Aísla tu ventana, salvo de las ventanas emergentes que abres tú.' });
	}
	return result({
		...base,
		status: value === null ? 'missing' : 'improvable',
		explanation: value === null ? 'Una web que abra la tuya en otra ventana conserva una referencia a ella y podría redirigirla.' : 'Con este valor, tu ventana no queda aislada de las webs que la abren.',
		recommendation,
	});
};

export const corp: Check = (ctx) => {
	const { value, token } = read(ctx, 'Cross-Origin-Resource-Policy');
	const base = { id: 'corp' as const, title: 'Cross-Origin-Resource-Policy', value };
	if (token === 'same-origin' || token === 'same-site') {
		return result({ ...base, status: 'ok', bonus: POINTS.corp.bonus, explanation: 'Otras webs no pueden cargar este recurso directamente.' });
	}
	return result({
		...base,
		status: 'info',
		explanation: value === null ? 'Opcional: impide que otras webs carguen tus recursos. No resta puntos.' : 'Permite que otras webs carguen este recurso. Es lo normal en APIs y archivos públicos.',
		recommendation: value === null ? 'Si nadie tiene que cargar tus recursos desde fuera, envía Cross-Origin-Resource-Policy: same-origin.' : null,
	});
};

export const coep: Check = (ctx) => {
	const { value, token } = read(ctx, 'Cross-Origin-Embedder-Policy');
	const base = { id: 'coep' as const, title: 'Cross-Origin-Embedder-Policy', value };
	if (token === 'require-corp' || token === 'credentialless') {
		return result({ ...base, status: 'ok', bonus: POINTS.coep.bonus, explanation: 'Limita los recursos de otros orígenes que puede cargar la página. Junto con COOP, la aísla.' });
	}
	return result({ ...base, status: 'info', explanation: 'Opcional: solo hace falta si usas funciones como SharedArrayBuffer. Puede romper contenido de terceros y no resta puntos.' });
};
