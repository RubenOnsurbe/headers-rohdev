/** Pestaña CSP: avisos y desglose de cada política. Todo con textContent. */
import type { Analysis } from '../lib/analyze';
import type { CheckStatus } from '../lib/checks/types';
import { allowsNothing, DIRECTIVE_HELP, type CspIssue, type PolicyAnalysis } from '../lib/csp';
import { byId } from './dom';
import { copyButton, dataTable, h, replace, statusTag } from './render';

const SEVERITY: Record<CspIssue['severity'], CheckStatus> = { danger: 'danger', warn: 'improvable', info: 'info' };
const card = 'rounded-2xl border border-white/10 bg-white/5 p-6';

const sources = (list: string[]) => h('span', 'flex flex-wrap gap-1.5', ...list.map((s) => h('span', 'whitespace-normal break-all rounded border border-white/15 px-2 py-0.5 font-mono text-xs text-white', s)));

function policySection(p: PolicyAnalysis, title: string): HTMLElement {
	const section = h('section', card);
	section.setAttribute('aria-label', title);
	section.append(
		h('div', 'flex flex-wrap items-center justify-between gap-3', h('h3', 'text-lg font-bold', title), copyButton(p.policy.raw, `Copiar ${title}`)),
		h('pre', 'raw-block', p.policy.raw),
		p.issues.length === 0
			? h('p', 'mt-4 flex flex-wrap items-center gap-3 text-white/80', statusTag('ok'), 'Sin avisos en esta política.')
			: h(
					'ul',
					'mt-4 space-y-3',
					...p.issues.map((i) =>
						h('li', 'flex flex-col items-start gap-x-4 gap-y-1 sm:flex-row', h('span', 'shrink-0 sm:w-32', statusTag(SEVERITY[i.severity])), h('div', 'min-w-0 flex-1 break-words', h('p', 'text-white/80', i.message), h('p', 'text-sm text-cyan-300', i.recommendation))),
					),
				),
		dataTable(
			'Directivas',
			[{ label: 'Directiva', rowHeader: true, className: 'font-mono' }, { label: 'Fuentes', className: 'cell-wrap' }, { label: 'Para qué sirve', className: 'cell-text' }],
			p.policy.directives.map((d) => [d.name, d.sources.length ? sources(d.sources) : '—', `${DIRECTIVE_HELP[d.name] ?? 'Directiva desconocida: el navegador la ignora.'}${d.sources.length > 0 && allowsNothing(d) ? ' Aquí no se permite nada.' : ''}`]),
		),
	);
	return section;
}

export function renderCsp({ csp }: Analysis): void {
	const total = csp.enforced.length + csp.reportOnly.length;
	const name = (base: string, i: number, n: number) => (n > 1 ? `${base} (${i + 1} de ${n})` : base);
	replace(
		byId('csp-result'),
		total === 0 &&
			h(
				'div',
				card,
				h('p', 'flex flex-wrap items-center gap-3 text-white/80', statusTag('missing'), 'La respuesta no lleva Content-Security-Policy.'),
				h('p', 'mt-3 text-white/80', 'En la pestaña Configuración tienes un punto de partida. Empieza en modo Report-Only: verás en la consola qué bloquearía, sin romper nada.'),
			),
		csp.enforced.length > 1 && h('p', 'notice', 'Hay varias políticas y se aplican todas a la vez: un recurso tiene que cumplirlas todas, así que gana la más restrictiva. Un aviso de una política puede estar ya cubierto por otra; para la nota solo cuentan los que no cubre ninguna.'),
		csp.reportOnly.length > 0 && h('p', 'notice', 'Content-Security-Policy-Report-Only solo avisa: no bloquea nada y no puntúa.'),
		...csp.enforced.map((p, i) => policySection(p, name('Content-Security-Policy', i, csp.enforced.length))),
		...csp.reportOnly.map((p, i) => policySection(p, name('Content-Security-Policy-Report-Only', i, csp.reportOnly.length))),
	);
}
