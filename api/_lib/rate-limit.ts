/**
 * Límite por IP en la memoria de cada instancia: 10 por minuto y 100 al día.
 * Es la segunda barrera. La principal es la regla de Vercel Firewall (docs/despliegue.md),
 * que cuenta entre todas las instancias. Aquí no hay almacén externo: al reciclarse la
 * instancia, el contador empieza de cero.
 * La IP no se guarda: solo un hash con una clave aleatoria que muere con la instancia.
 */
import { createHmac, randomBytes } from 'node:crypto';

const MINUTE = 60_000;
const DAY = 86_400_000;
const MAX_ENTRIES = 5_000;

interface Entry {
	minuteStart: number;
	minute: number;
	dayStart: number;
	day: number;
}

export function createRateLimiter(perMinute = 10, perDay = 100) {
	const key = randomBytes(32);
	const entries = new Map<string, Entry>();

	return (ip: string, now = Date.now()): boolean => {
		const id = createHmac('sha256', key).update(ip).digest('base64');
		const entry = entries.get(id) ?? { minuteStart: now, minute: 0, dayStart: now, day: 0 };
		if (now - entry.minuteStart >= MINUTE) Object.assign(entry, { minuteStart: now, minute: 0 });
		if (now - entry.dayStart >= DAY) Object.assign(entry, { dayStart: now, day: 0 });
		if (entry.minute >= perMinute || entry.day >= perDay) return false;
		entry.minute += 1;
		entry.day += 1;
		// Al final del mapa, para que se descarten antes las más antiguas.
		entries.delete(id);
		entries.set(id, entry);
		if (entries.size > MAX_ENTRIES) entries.delete(entries.keys().next().value!);
		return true;
	};
}
