import { POINTS } from '../../data/scoring';
import { cookieIssues, parseSetCookie } from '../cookies';
import { getAll } from '../response';
import { result, type Check } from './types';

export const cookies: Check = (ctx) => {
	const all = getAll(ctx, 'Set-Cookie').map(parseSetCookie);
	const base = { id: 'cookies' as const, title: 'Cookies' };
	if (all.length === 0) {
		return result({ ...base, status: 'info', value: null, explanation: 'Esta respuesta no crea cookies. Otras páginas, como la de inicio de sesión, podrían crearlas.' });
	}
	const value = all.map((c) => c.name).join(', ');
	let penalty = 0;
	let danger = false;
	const details: string[] = [];
	for (const cookie of all) {
		for (const issue of cookieIssues(cookie)) {
			const minor = issue.id === 'httponly' || issue.id === 'samesite';
			penalty += minor ? POINTS.cookies.minor : POINTS.cookies.insecure;
			if (cookie.session && issue.id === 'secure') danger = true;
			details.push(`${cookie.name}: ${issue.message}`);
		}
	}
	if (details.length === 0) return result({ ...base, status: 'ok', value, explanation: 'Todas llevan Secure, HttpOnly y SameSite.' });
	return result({
		...base,
		status: danger ? 'danger' : 'improvable',
		value,
		penalty: Math.min(penalty, POINTS.cookies.cap),
		details,
		explanation: danger ? 'Una cookie que parece de sesión puede viajar sin cifrar: quien la capture podría entrar en la cuenta.' : 'A alguna cookie le falta un atributo de protección.',
		recommendation: 'Crea las cookies con Secure, HttpOnly y SameSite=Lax (o Strict). Deja sin HttpOnly solo las que tu JavaScript necesite leer. Para las de sesión, usa además el prefijo __Host-.',
	});
};
