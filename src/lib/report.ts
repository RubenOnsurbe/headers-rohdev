/** Informe en Markdown. Los valores de las cookies no llegan aquí: se ocultan al leer las cabeceras. */
import type { FetchHeadersResponse } from '../../api/_lib/types';
import { MAX_BASE } from '../data/scoring';
import type { Analysis } from './analyze';
import { STATUS_LABEL } from './checks/types';
import { connectionFacts } from './connection';

export interface AnalysisState {
	analysis: Analysis | null;
	/** Respuesta de la función, solo en modo URL. */
	response: FetchHeadersResponse | null;
	/** De dónde salen las cabeceras («cabeceras pegadas», «ejemplo: Normal»…). */
	origin: string;
}

/** Código en línea seguro: la valla es más larga que cualquier secuencia de acentos graves del valor. */
export function code(value: string): string {
	const flat = value.replace(/\s+/g, ' ').trim();
	if (flat === '') return '(vacío)';
	const longest = Math.max(0, ...(flat.match(/`+/g) ?? []).map((m) => m.length));
	const fence = '`'.repeat(longest + 1);
	const pad = longest > 0 ? ' ' : '';
	return `${fence}${pad}${flat}${pad}${fence}`;
}

export function buildReport(state: AnalysisState, now: Date): string {
	const { analysis, response } = state;
	if (!analysis) return '';
	const { score, checks } = analysis;
	const out: string[] = ['# Informe de cabeceras de seguridad HTTP', ''];
	out.push(`- Origen: ${response ? code(response.finalUrl) : state.origin}`);
	out.push(`- Fecha: ${now.toLocaleString('es-ES', { dateStyle: 'long', timeStyle: 'short' })}`);
	out.push(`- Nota: **${score.grade}** (${score.total} de ${MAX_BASE} puntos)`);
	out.push(`- Desglose: ${score.base} base, +${score.bonus} de bonificación, −${score.penalty} de penalización${score.capped ? '; limitada a B por tener algo en PELIGRO' : ''}`);
	out.push('', score.summary, '');

	if (response) {
		out.push('## Petición', '');
		for (const f of connectionFacts(response, now)) out.push(`- ${f.label}: ${code(f.value)}${f.note ? ` ${f.note}` : ''}`);
		if (response.redirects.length) {
			out.push('', 'Redirecciones:', '');
			response.redirects.forEach((r, i) => out.push(`${i + 1}. ${r.status} ${code(r.url)}`));
		}
		out.push('');
	}

	out.push('## Comprobaciones', '');
	for (const c of checks) {
		out.push(`### ${c.title} · ${STATUS_LABEL[c.status]}`, '');
		if (c.value !== null) out.push(`- Valor: ${code(c.value)}`);
		out.push(`- ${c.explanation.replace(/</g, '&lt;')}`);
		for (const d of c.details) out.push(`  - ${code(d)}`);
		if (c.recommendation) out.push(`- Recomendación: ${code(c.recommendation)}`);
		out.push('');
	}

	out.push('## Todas las cabeceras', '');
	for (const h of analysis.ctx.headers) out.push(`- ${code(`${h.name}: ${h.value}`)}`);
	out.push('', '---', '', 'Generado con headers.rohdev.es. La nota mide las cabeceras, no la seguridad completa de la web.', '');
	return out.join('\n');
}
