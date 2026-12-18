/** Registro de peticiones: «→ GET https://example.com … 301», una línea por salto. Todo con textContent. */
import type { FetchHeadersResponse } from '../../api/_lib/types';
import { byId } from './dom';
import { h } from './render';

// Clases literales para que Tailwind las genere.
const TONE = { ok: 'query-rcode-ok', warn: 'query-rcode-warn', fail: 'query-rcode-fail', muted: 'query-rcode-muted' } as const;
type Tone = keyof typeof TONE;

const list = () => byId<HTMLOListElement>('query-log');

function setCounter(text: string): void {
	const c = byId('log-counter');
	if (c) c.textContent = text;
}

const line = (url: string, result: string | null, tone: Tone = 'muted') =>
	h('li', `query-line${result === null ? ' is-pending' : ''}`, h('span', 'query-arrow', '→'), h('span', 'query-type', 'GET'), h('span', 'query-name', url), h('span', 'query-dots', '…'), result !== null && h('span', TONE[tone], result));

export function logIdle(): void {
	list()?.replaceChildren(h('li', 'query-line text-white/60', '$ esperando un análisis'));
	setCounter('0 peticiones');
}

export function logLocal(headers: number): void {
	list()?.replaceChildren(h('li', 'query-line text-white/60', '$ análisis local'), h('li', `query-line ${TONE.ok}`, `✓ ${headers} ${headers === 1 ? 'cabecera leída' : 'cabeceras leídas'} en tu navegador. No se ha enviado nada.`));
	setCounter('0 peticiones');
}

export function logStart(url: string): void {
	list()?.replaceChildren(h('li', 'query-line text-white/60', `$ curl -sIL ${url}`), line(url, null));
	setCounter('En curso');
}

export function logResponse(r: FetchHeadersResponse): void {
	const el = list();
	if (!el) return;
	el.lastElementChild?.remove();
	for (const hop of r.redirects) el.append(line(hop.url, String(hop.status), 'warn'));
	el.append(line(r.finalUrl, `${r.status} · ${r.timingMs} ms en total`, r.status >= 400 ? 'fail' : 'ok'));
	const count = r.redirects.length + 1;
	setCounter(`${count} ${count === 1 ? 'petición' : 'peticiones'}`);
}

export function logError(code: string): void {
	const el = list();
	if (!el) return;
	const pending = el.querySelector('.is-pending');
	pending?.classList.remove('is-pending');
	pending?.append(h('span', TONE.fail, code.replace(/_/g, ' ')));
	setCounter('Con errores');
}
