/** Exportación del informe: copiar en Markdown, descargar .md e imprimir. Copiado de dns-rohdev. */
import { buildReport } from '../lib/report';
import { byId, copyWithFeedback, downloadText } from './dom';
import { state } from './state';

const report = () => buildReport(state, new Date());

function update(): void {
	const text = report();
	for (const id of ['export-preview', 'print-report']) {
		const el = byId(id);
		if (el) el.textContent = text;
	}
}
document.addEventListener('headers:change', update);

byId('export-copy')?.addEventListener('click', (event) => {
	const text = report();
	if (text) void copyWithFeedback(event.currentTarget as HTMLButtonElement, text);
});
byId('export-download')?.addEventListener('click', () => {
	const text = report();
	const host = state.response ? `-${new URL(state.response.finalUrl).hostname.replace(/[^a-z0-9.-]/gi, '-')}` : '';
	if (text) downloadText(`informe-cabeceras${host}.md`, text, 'text/markdown');
});
byId('export-print')?.addEventListener('click', () => {
	update();
	window.print();
});
// También con Ctrl+P.
window.addEventListener('beforeprint', update);
