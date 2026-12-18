/** Datos de la petición en modo URL, listos para mostrar. */
import type { FetchHeadersResponse } from '../../api/_lib/types';
import type { CheckStatus } from './checks/types';

export interface Fact {
	label: string;
	value: string;
	status: CheckStatus | null;
	note: string | null;
}

const DAY = 86_400_000;
export const EXPIRY_WARNING_DAYS = 30;

const isHttp = (url: string) => url.startsWith('http:');

/** ¿HTTP redirige a HTTPS? Solo se sabe si la petición empezó por http://. */
export function httpsRedirect(response: FetchHeadersResponse): 'si' | 'no' | 'sin-comprobar' {
	const first = response.redirects[0]?.url ?? response.finalUrl;
	if (!isHttp(first)) return 'sin-comprobar';
	return isHttp(response.finalUrl) ? 'no' : 'si';
}

const date = (d: Date) => d.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export function connectionFacts(response: FetchHeadersResponse, now: Date): Fact[] {
	const facts: Fact[] = [];
	const add = (label: string, value: string, status: CheckStatus | null = null, note: string | null = null) => facts.push({ label, value, status, note });

	add('URL final', response.finalUrl);
	add('Código', String(response.status), null, response.status === 206 ? 'Es normal: solo pedimos el primer byte.' : response.status >= 400 ? 'La web ha respondido con un error. Sus cabeceras pueden ser distintas de las de una página normal.' : null);

	const redirect = httpsRedirect(response);
	if (redirect === 'si') add('HTTP a HTTPS', 'Redirige', 'ok');
	else if (redirect === 'no') add('HTTP a HTTPS', 'No redirige', 'danger', 'La web se puede usar sin cifrar.');
	else add('HTTP a HTTPS', 'Sin comprobar', 'info', 'Has analizado la dirección https://. Analiza la http:// para ver si redirige.');
	// Un salto de HTTPS a HTTP en mitad de la cadena expone la visita.
	const chain = [...response.redirects.map((r) => r.url), response.finalUrl];
	if (chain.some((url, i) => i > 0 && isHttp(url) && !isHttp(chain[i - 1]))) add('Redirecciones', 'Pasa de HTTPS a HTTP', 'danger', 'Una de las redirecciones lleva a una dirección sin cifrar.');

	if (response.tls) {
		const { protocol, issuer, validTo } = response.tls;
		add('TLS', protocol ?? 'Desconocida', protocol === 'TLSv1.3' || protocol === 'TLSv1.2' ? 'ok' : 'improvable', 'Es la versión negociada en esta petición; la web puede admitir otras.');
		add('Emisor del certificado', issuer ?? 'Desconocido');
		const expires = validTo ? new Date(validTo) : null;
		if (expires && !Number.isNaN(expires.getTime())) {
			const days = Math.floor((expires.getTime() - now.getTime()) / DAY);
			add('Caduca el', date(expires), days < EXPIRY_WARNING_DAYS ? 'improvable' : 'ok', days === 1 ? 'Queda 1 día.' : `Quedan ${days} días.`);
		}
	}
	add('Protocolo', `HTTP/${response.httpVersion}`, null, 'Siempre preguntamos con HTTP/1.1: no indica si tu web admite HTTP/2 o HTTP/3.');
	add('Tiempo total', `${response.timingMs} ms`, null, 'Desde nuestro servidor, con redirecciones incluidas.');
	return facts;
}
