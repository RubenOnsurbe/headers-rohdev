/** Pestaña Resumen: nota, desglose, prioridades y datos de la petición. */
import type { FetchHeadersResponse } from '../../api/_lib/types';
import { MAX_BASE, type Grade } from '../data/scoring';
import type { Analysis } from '../lib/analyze';
import type { CheckResult, CheckStatus } from '../lib/checks/types';
import { connectionFacts } from '../lib/connection';
import { scoreText } from '../lib/score';
import { byId } from './dom';
import { h, replace, statusTag } from './render';

// Clases literales para que Tailwind las genere.
const GRADE_CLASS: Record<Grade, string> = { 'A+': 'grade-top', A: 'grade-top', B: '', C: '', D: 'grade-low', E: 'grade-fail', F: 'grade-fail' };
const ORDER: Record<CheckStatus, number> = { danger: 0, missing: 1, improvable: 2, info: 3, ok: 4 };

/** Puntos que se ganarían arreglándolo. */
const gain = (c: CheckResult) => c.max - c.points + c.penalty;

export function renderSummary({ score, checks }: Analysis, warnings: string[]): void {
	const letter = byId('grade-letter');
	if (letter) {
		letter.textContent = score.grade;
		letter.className = `grade-letter ${GRADE_CLASS[score.grade]}`;
	}
	byId('grade')?.setAttribute('aria-label', scoreText(score));
	const bar = byId('score-bar');
	if (bar) bar.style.width = `${Math.min(100, score.total)}%`;
	const set = (id: string, text: string) => {
		const el = byId(id);
		if (el) el.textContent = text;
	};
	set('score-total', `${score.total} / ${MAX_BASE}`);
	set('score-summary', score.summary);
	set('score-breakdown', `${score.base} puntos base · +${score.bonus} de bonificación · −${score.penalty} de penalización${score.capped ? ' · limitada a B por tener algo en PELIGRO' : ''}`);

	const counts = (['ok', 'improvable', 'missing', 'danger'] as const).map((status) => ({ status, n: checks.filter((c) => c.status === status).length }));
	replace(byId('score-counts'), ...counts.filter((c) => c.n > 0).map((c) => h('li', 'flex items-center gap-2', statusTag(c.status), h('span', 'font-mono text-sm text-white', String(c.n)))));

	const warningBox = byId('input-warnings');
	if (warningBox) warningBox.hidden = warnings.length === 0;
	replace(warningBox, ...warnings.map((w) => h('p', null, w)));

	const todo = checks.filter((c) => c.status !== 'ok' && c.status !== 'info').sort((a, b) => ORDER[a.status] - ORDER[b.status] || gain(b) - gain(a));
	replace(
		byId('priorities'),
		...(todo.length === 0
			? [h('p', 'text-white/80', 'No hay nada pendiente. Recuerda que la nota solo mide las cabeceras: no dice que la web no tenga otros fallos.')]
			: [
					h(
						'ol',
						'space-y-3',
						...todo.map((c) =>
							h(
								'li',
								'flex flex-col items-start gap-x-4 gap-y-1 border-b border-white/10 pb-3 last:border-b-0 last:pb-0 sm:flex-row',
								h('span', 'shrink-0 sm:w-32', statusTag(c.status)),
								h('div', 'min-w-0 flex-1', h('p', 'font-medium text-white', c.title), h('p', 'text-sm text-white/80', c.explanation)),
								gain(c) > 0 && h('span', 'chip shrink-0', `+${gain(c)} puntos`),
							),
						),
					),
				]),
	);
}

export function renderConnection(response: FetchHeadersResponse | null): void {
	const section = byId('connection');
	if (section) section.hidden = response === null;
	if (!response) return;
	replace(
		byId('connection-facts'),
		...connectionFacts(response, new Date()).flatMap((f) => [
			h('dt', null, f.label),
			h('dd', null, h('span', 'mr-2 break-all', f.value), f.status && f.status !== 'info' && statusTag(f.status), f.note && h('span', 'block font-sans text-sm text-white/60', f.note)),
		]),
	);
}
