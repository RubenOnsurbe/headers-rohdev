/** Pestaña Configuración: fragmento para cada servidor, con copiar y descargar. */
import { generate, type Platform } from '../lib/config';
import { buildPlan, isEmpty, type CspMode, type Snippet } from '../lib/config/plan';
import { byId, copyWithFeedback, downloadText } from './dom';
import { h, replace } from './render';
import { state } from './state';

let platform: Platform = 'vercel';
let mode: CspMode = 'report-only';
let snippet: Snippet | null = null;

function update(): void {
	if (!state.analysis) return;
	const plan = buildPlan(state.analysis, mode);
	const empty = isEmpty(plan);
	byId('config-empty')?.toggleAttribute('hidden', !empty);
	byId('config-body')?.toggleAttribute('hidden', empty);
	snippet = generate(platform, plan);
	const hasContent = snippet.content !== '';
	byId('config-snippet')?.toggleAttribute('hidden', !hasContent);
	const code = byId('config-code');
	if (code) code.textContent = snippet.content;
	const filename = byId('config-filename');
	if (filename) filename.textContent = snippet.filename;
	// Las notas generales (cookies, CORS…) también valen cuando no hay nada que generar.
	replace(byId('config-notes'), ...(empty ? [] : snippet.notes).concat(plan.notes).map((n) => h('li', null, n)));
	byId('config-notes-box')?.toggleAttribute('hidden', plan.notes.length === 0 && (empty || snippet.notes.length === 0));
}

function bindGroup(attribute: 'platform' | 'cspMode', selector: string, onSelect: (value: string) => void): void {
	const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>(selector));
	for (const button of buttons) {
		button.addEventListener('click', () => {
			for (const b of buttons) b.setAttribute('aria-pressed', String(b === button));
			onSelect(button.dataset[attribute] ?? '');
			update();
		});
	}
}
bindGroup('platform', '[data-platform]', (v) => (platform = v as Platform));
bindGroup('cspMode', '[data-csp-mode]', (v) => (mode = v as CspMode));

byId('config-copy')?.addEventListener('click', (event) => {
	if (snippet) void copyWithFeedback(event.currentTarget as HTMLButtonElement, snippet.content);
});
byId('config-download')?.addEventListener('click', () => {
	if (snippet) downloadText(snippet.filename, snippet.content);
});

document.addEventListener('headers:change', update);
