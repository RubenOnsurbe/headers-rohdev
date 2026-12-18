/**
 * Ayudas para pintar resultados. Copiadas de dns-rohdev y adaptadas.
 *
 * TODO lo que viene de la web analizada se pinta con textContent: nunca innerHTML.
 * Las cabeceras las controla un tercero y pueden traer HTML o scripts a propósito.
 * Ninguna URL recibida se convierte en enlace.
 */
import { STATUS_LABEL, type CheckStatus } from '../lib/checks/types';

export type Child = Node | string | null | undefined | false;

/** Crea un elemento con clases y contenido de texto o hijos. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string | null, ...children: Child[]): HTMLElementTagNameMap[K] {
	const el = document.createElement(tag);
	if (className) el.className = className;
	for (const child of children) {
		if (child === null || child === undefined || child === false) continue;
		el.append(typeof child === 'string' ? document.createTextNode(child) : child);
	}
	return el;
}

/** Vacía un contenedor y pone los nodos nuevos. */
export function replace(container: Element | null, ...nodes: Child[]): void {
	container?.replaceChildren(...(nodes.filter(Boolean) as (Node | string)[]));
}

// Nombres de clase literales: Tailwind solo genera las que encuentra escritas tal cual.
const STATUS_CLASS: Record<CheckStatus, string> = {
	ok: 'status-pass',
	improvable: 'status-warn',
	missing: 'status-fail',
	danger: 'status-fail',
	info: 'status-muted',
};

/** Etiqueta de estado con punto ●: el estado siempre va en texto, no solo en color. */
export const statusTag = (status: CheckStatus, label = STATUS_LABEL[status]): HTMLSpanElement => h('span', `status-tag ${STATUS_CLASS[status]}`, label);

/** Botón de copiar un valor concreto (lo atiende initCopyButtons). */
export function copyButton(value: string, label: string): HTMLButtonElement {
	const b = h('button', 'action-secondary shrink-0 px-2.5 py-1 text-xs', 'Copiar');
	b.type = 'button';
	b.dataset.copyText = value;
	b.setAttribute('aria-label', label);
	return b;
}

export interface Column {
	label: string;
	/** Celda de cabecera de fila (<th scope="row">). */
	rowHeader?: boolean;
	className?: string;
}

/** Tabla accesible: <caption>, <th scope="col"> y <th scope="row">. */
export function dataTable(caption: string, columns: Column[], rows: Child[][]): HTMLDivElement {
	const table = h('table', 'data-table', h('caption', null, caption));
	const headRow = h('tr');
	for (const c of columns) {
		const th = h('th', null, c.label);
		th.scope = 'col';
		headRow.append(th);
	}
	const body = h('tbody');
	for (const row of rows) {
		const tr = h('tr');
		row.forEach((cell, i) => {
			const col = columns[i];
			const el = h(col.rowHeader ? 'th' : 'td', col.className, cell);
			if (col.rowHeader) el.setAttribute('scope', 'row');
			tr.append(el);
		});
		body.append(tr);
	}
	table.append(h('thead', null, headRow), body);
	const wrap = h('div', 'table-wrap', table);
	// Con desplazamiento horizontal, la tabla tiene que poder recorrerse con el teclado.
	wrap.tabIndex = 0;
	wrap.setAttribute('role', 'region');
	wrap.setAttribute('aria-label', caption);
	return wrap;
}
