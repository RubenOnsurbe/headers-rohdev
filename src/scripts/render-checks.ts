/** Pestañas Comprobaciones y Todas las cabeceras. Todo con textContent. */
import type { Analysis } from '../lib/analyze';
import type { CheckResult } from '../lib/checks/types';
import type { Header } from '../lib/response';
import { byId, debounce } from './dom';
import { copyButton, dataTable, h, replace, statusTag } from './render';

function points(c: CheckResult): string {
	const parts: string[] = [];
	if (c.max > 0) parts.push(`${c.points} / ${c.max}`);
	if (c.bonus > 0) parts.push(`+${c.bonus}`);
	if (c.penalty > 0) parts.push(`−${c.penalty}`);
	return parts.join(' · ') || '—';
}

const explanation = (c: CheckResult) =>
	h(
		'div',
		'space-y-2',
		h('p', null, c.explanation),
		c.details.length > 0 && h('ul', 'list-disc space-y-1 pl-5 text-sm marker:text-cyan-400', ...c.details.map((d) => h('li', null, d))),
		c.recommendation && h('p', 'text-sm text-cyan-300', `Recomendación: ${c.recommendation}`),
	);

const yesNo = (value: boolean) => (value ? 'Sí' : 'No');

export function renderChecks({ checks, cookies }: Analysis): void {
	replace(
		byId('checks-table'),
		dataTable(
			'Comprobaciones de seguridad',
			[{ label: 'Comprobación', rowHeader: true, className: 'whitespace-normal' }, { label: 'Estado', className: 'align-top' }, { label: 'Qué significa', className: 'cell-text' }, { label: 'Valor', className: 'cell-wrap align-top' }, { label: 'Puntos', className: 'align-top' }],
			checks.map((c) => [c.title, statusTag(c.status), explanation(c), c.value ?? '—', points(c)]),
		),
	);
	replace(
		byId('cookies-table'),
		cookies.length > 0 &&
			dataTable(
				'Cookies · sin valores',
				[{ label: 'Nombre', rowHeader: true, className: 'cell-wrap font-mono' }, { label: 'Secure' }, { label: 'HttpOnly' }, { label: 'SameSite' }, { label: 'Prefijo' }, { label: 'Avisos', className: 'cell-text' }],
				cookies.map(({ cookie, issues }) => [
					cookie.name,
					yesNo(cookie.secure),
					yesNo(cookie.httpOnly),
					cookie.sameSite ?? 'No indicado',
					cookie.prefix ?? '—',
					issues.length ? h('ul', 'space-y-1 text-sm', ...issues.map((i) => h('li', null, i.message))) : statusTag('ok'),
				]),
			),
	);
}

// ---------- Todas las cabeceras ----------

let rows: { tr: HTMLTableRowElement; haystack: string }[] = [];

function applyFilter(): void {
	const q = (byId<HTMLInputElement>('headers-filter')?.value ?? '').trim().toLowerCase();
	let shown = 0;
	for (const r of rows) {
		r.tr.hidden = q !== '' && !r.haystack.includes(q);
		if (!r.tr.hidden) shown++;
	}
	const count = byId('headers-count');
	if (count) count.textContent = q ? `MOSTRANDO ${shown} DE ${rows.length} CABECERAS` : `${rows.length} ${rows.length === 1 ? 'CABECERA' : 'CABECERAS'}`;
}

export function renderHeaders(headers: readonly Header[]): void {
	rows = headers.map((header, i) => {
		const th = h('th', 'font-mono', header.name);
		th.scope = 'row';
		const tr = h(
			'tr',
			null,
			h('td', 'align-top text-white/60', String(i + 1)),
			th,
			h('td', 'min-w-[20rem] whitespace-normal break-all align-top', header.value || '(vacío)'),
			h('td', 'align-top', copyButton(`${header.name}: ${header.value}`, `Copiar ${header.name}`)),
		);
		return { tr, haystack: `${header.name}: ${header.value}`.toLowerCase() };
	});
	replace(byId('headers-body'), ...rows.map((r) => r.tr));
	const filter = byId<HTMLInputElement>('headers-filter');
	if (filter) filter.value = '';
	applyFilter();
}

byId('headers-filter')?.addEventListener('input', debounce(applyFilter, 120));
