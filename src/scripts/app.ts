/**
 * Controlador de la página: entrada (URL o cabeceras pegadas), análisis y resultados.
 *
 * - «Pegar cabeceras» y los ejemplos funcionan enteros en el navegador.
 * - En modo URL solo se envía la URL, a nuestra función, y solo al pulsar «Analizar».
 * - Las URLs internas no llegan a salir: se propone pegar las cabeceras.
 */
import type { FetchHeadersResponse } from '../../api/_lib/types';
import { EXAMPLES } from '../data/examples';
import { analyze } from '../lib/analyze';
import { readUserUrl } from '../lib/internal-url';
import { parsePasted } from '../lib/parse-pasted';
import type { Header } from '../lib/response';
import { scoreText } from '../lib/score';
import { byId, copyWithFeedback, setFieldError } from './dom';
import { requestHeaders } from './network';
import { logError, logIdle, logLocal, logResponse, logStart } from './query-log';
import { renderChecks, renderHeaders } from './render-checks';
import { renderCsp } from './render-csp';
import { renderConnection, renderSummary } from './render-summary';
import { buildShareLink, readSharedUrl } from './share';
import { setState } from './state';
import { activateTab } from './tabs';

const urlInput = byId<HTMLInputElement>('url-input')!;
const urlError = byId('url-error');
const pasteInput = byId<HTMLTextAreaElement>('paste-input')!;
const pasteError = byId('paste-error');
const internalBox = byId('internal-box');
const heroCmd = byId('hero-cmd');
const signal = byId('results-signal');
const results = byId('resultados');
const shareButton = byId<HTMLButtonElement>('share-link');
const submit = byId<HTMLButtonElement>('url-submit');

let controller: AbortController | null = null;
/** Última URL analizada, para «Copiar enlace». */
let lastUrl: string | null = null;

const setSignal = (text: string) => {
	if (signal) signal.textContent = text;
};

function setBusy(busy: boolean): void {
	results?.setAttribute('aria-busy', String(busy));
	if (submit) submit.disabled = busy;
}

/** Cancela una petición en curso: su respuesta ya no interesa. */
function cancelRequest(): void {
	controller?.abort();
	controller = null;
	setBusy(false);
}

function showResults(show: boolean): void {
	document.querySelectorAll<HTMLElement>('#resultados [data-empty]').forEach((el) => (el.hidden = show));
	document.querySelectorAll<HTMLElement>('#resultados [data-results]').forEach((el) => (el.hidden = !show));
	document.documentElement.classList.toggle('has-report', show);
}

function setShareUrl(url: string | null): void {
	lastUrl = url;
	if (shareButton) shareButton.disabled = url === null;
}

function clearErrors(): void {
	setFieldError(urlInput, urlError, null);
	setFieldError(pasteInput, pasteError, null);
	if (internalBox) internalBox.hidden = true;
}

function show(headers: Header[], https: boolean, warnings: string[], origin: string, response: FetchHeadersResponse | null): void {
	const analysis = analyze({ headers, https });
	renderSummary(analysis, warnings);
	renderConnection(response);
	renderChecks(analysis);
	renderCsp(analysis);
	renderHeaders(headers);
	setState({ analysis, response, origin });
	showResults(true);
	activateTab('resumen');
	setSignal(`ESCANEO · COMPLETADO · ${scoreText(analysis.score)}`);
	results?.scrollIntoView({ block: 'start' });
}

/** Deja la sección de resultados vacía: un error nunca convive con el resultado anterior. */
function reset(message: string): void {
	setState({ analysis: null, response: null, origin: '' });
	showResults(false);
	setSignal(message);
}

// ---------- Microtexto del hero ----------

function updateHeroCmd(): void {
	if (heroCmd) heroCmd.textContent = `$ curl -I ${urlInput.value.trim().split(/\s+/)[0]?.slice(0, 80) || 'example.com'}`;
}
urlInput.addEventListener('input', () => {
	updateHeroCmd();
	clearErrors();
});
pasteInput.addEventListener('input', clearErrors);

// ---------- Modo URL ----------

async function analyzeUrl(): Promise<void> {
	clearErrors();
	const target = readUserUrl(urlInput.value);
	if (!target.ok) {
		setFieldError(urlInput, urlError, target.message);
		if (internalBox) internalBox.hidden = target.kind === 'formato';
		urlInput.focus();
		return;
	}
	cancelRequest();
	const current = new AbortController();
	controller = current;
	setBusy(true);
	setShareUrl(target.url);
	reset('ESCANEO · EN CURSO');
	logStart(target.url);

	const follow = byId<HTMLInputElement>('follow-redirects')?.checked ?? true;
	const result = await requestHeaders(target.url, follow, current.signal);
	if (controller !== current) return;
	controller = null;
	setBusy(false);

	if (!result.ok) {
		logError(result.code);
		setFieldError(urlInput, urlError, result.message);
		if (internalBox) internalBox.hidden = result.code !== 'DESTINO_BLOQUEADO';
		setSignal('ESCANEO · CON ERRORES');
		urlInput.focus();
		return;
	}
	logResponse(result.value);
	const { headers, finalUrl, redirects, status } = result.value;
	const warnings: string[] = [];
	if (redirects.length === 0 && status >= 300 && status < 400) warnings.push('La respuesta es una redirección y no la hemos seguido: estas cabeceras son las de la redirección, no las de la página final.');
	if (status >= 400) warnings.push(`La web ha respondido con un error ${status}. Algunas bloquean las herramientas automáticas: si quieres la nota de la página real, pega sus cabeceras.`);
	show(
		headers.map(([name, value]) => ({ name, value })),
		finalUrl.startsWith('https:'),
		warnings,
		finalUrl,
		result.value,
	);
}

byId('url-form')?.addEventListener('submit', (event) => {
	event.preventDefault();
	void analyzeUrl();
});

byId('go-paste')?.addEventListener('click', () => {
	activateTab('pegar');
	pasteInput.focus();
});

// ---------- Modo «Pegar cabeceras» y ejemplos ----------

function analyzePasted(origin = 'cabeceras pegadas'): void {
	clearErrors();
	cancelRequest();
	const parsed = parsePasted(pasteInput.value);
	if (!parsed.ok) {
		setFieldError(pasteInput, pasteError, parsed.error);
		pasteInput.focus();
		return;
	}
	setShareUrl(null);
	logLocal(parsed.value.headers.length);
	show(parsed.value.headers, byId<HTMLInputElement>('paste-https')?.checked ?? true, parsed.value.warnings, origin, null);
}

byId('paste-submit')?.addEventListener('click', () => analyzePasted());

document.querySelectorAll<HTMLButtonElement>('[data-example]').forEach((button) =>
	button.addEventListener('click', () => {
		const example = EXAMPLES.find((e) => e.id === button.dataset.example);
		if (!example) return;
		activateTab('pegar');
		pasteInput.value = example.text;
		const https = byId<HTMLInputElement>('paste-https');
		if (https) https.checked = true;
		analyzePasted(`ejemplo ficticio «${example.label}»`);
	}),
);

// ---------- Copiar enlace y Borrar todo ----------

shareButton?.addEventListener('click', () => {
	if (lastUrl) void copyWithFeedback(shareButton, buildShareLink(lastUrl));
});

byId('clear-all')?.addEventListener('click', () => {
	cancelRequest();
	urlInput.value = '';
	pasteInput.value = '';
	clearErrors();
	setShareUrl(null);
	const hint = byId('shared-hint');
	if (hint) hint.hidden = true;
	// Se vacía también lo pintado, aunque quede oculto.
	for (const id of ['checks-table', 'cookies-table', 'csp-result', 'headers-body', 'priorities', 'connection-facts', 'input-warnings', 'config-code', 'config-notes']) byId(id)?.replaceChildren();
	reset('ESPERANDO UN ANÁLISIS');
	logIdle();
	updateHeroCmd();
});

// ---------- Enlace compartido: se lee al cargar, pero no se analiza solo ----------

function loadShared(): void {
	const shared = readSharedUrl();
	if (!shared) return;
	activateTab('url');
	urlInput.value = shared;
	updateHeroCmd();
	const hint = byId('shared-hint');
	if (hint) hint.hidden = false;
}
window.addEventListener('hashchange', loadShared);
loadShared();
