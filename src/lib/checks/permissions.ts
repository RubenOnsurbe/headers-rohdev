import { POINTS } from '../../data/scoring';
import { getJoined } from '../response';
import { result, type Check } from './types';

const CORE = [
	{ id: 'camera', label: 'cámara' },
	{ id: 'microphone', label: 'micrófono' },
	{ id: 'geolocation', label: 'ubicación' },
];

/** «camera=(), geolocation=(self "https://example.com")» → mapa de capacidad a lista. */
export function parsePermissions(value: string): Map<string, string> {
	const entries = new Map<string, string>();
	// Comas solo fuera de los paréntesis.
	for (const part of value.split(/,(?![^(]*\))/)) {
		const m = part.trim().match(/^([a-z][a-z0-9-]*)\s*=\s*(\*|self|\(.*\)|"[^"]*")/i);
		if (m) entries.set(m[1].toLowerCase(), m[2].trim());
	}
	return entries;
}

const isOpen = (allow: string) => allow === '*' || /^\(\s*\*/.test(allow);

export const permissions: Check = (ctx) => {
	const value = getJoined(ctx, 'Permissions-Policy');
	const base = { id: 'permissions' as const, title: 'Permissions-Policy', max: POINTS.permissions.max, value };
	const recommendation = 'Cierra lo que no uses: Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=().';
	if (value === null) {
		return result({ ...base, status: 'missing', explanation: 'Un script de terceros puede pedir permiso para la cámara, el micrófono o la ubicación en nombre de tu web.', recommendation });
	}
	const entries = parsePermissions(value);
	if (entries.size === 0) {
		return result({ ...base, status: 'missing', explanation: 'La sintaxis no es válida y el navegador la ignora. Se escribe con iguales y paréntesis, no como en Feature-Policy.', recommendation });
	}
	const open = CORE.filter((c) => isOpen(entries.get(c.id) ?? ''));
	if (open.length) {
		return result({ ...base, status: 'improvable', points: POINTS.permissions.permissive, explanation: `Permite a cualquier origen pedir: ${open.map((c) => c.label).join(', ')}.`, recommendation });
	}
	const absent = CORE.filter((c) => !entries.has(c.id));
	if (absent.length === CORE.length) {
		return result({ ...base, status: 'improvable', explanation: 'Está, pero no limita la cámara, el micrófono ni la ubicación, que son las capacidades más sensibles.', recommendation });
	}
	if (absent.length) {
		return result({ ...base, status: 'improvable', points: POINTS.permissions.partial, explanation: `Limita algunas capacidades, pero no: ${absent.map((c) => c.label).join(', ')}.`, recommendation });
	}
	return result({ ...base, status: 'ok', points: POINTS.permissions.max, explanation: 'Limita quién puede pedir acceso a la cámara, el micrófono y la ubicación.' });
};
