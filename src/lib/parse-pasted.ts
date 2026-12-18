/**
 * Lee cabeceras pegadas. Todo ocurre en el navegador.
 *
 * Formatos admitidos:
 * - `curl -I`, `curl -sIL` (varias respuestas) y `curl -v` (líneas «< »).
 * - Herramientas de desarrollo: en bruto, en pares de líneas (nombre y valor) y el JSON de Firefox.
 * - PowerShell: `Invoke-WebRequest … | Select -Expand Headers`, en tabla o en lista.
 * - Lista simple `Nombre: valor`.
 *
 * Los valores de las cookies se ocultan aquí mismo: no llegan ni a la pantalla ni al informe.
 */
import { redactHeader } from '../../api/_lib/redact';
import type { Header } from './response';
import { fail, ok, type Result } from '../../api/_lib/result';

export const MAX_PASTE = 256 * 1024;

export interface PastedResponse {
	format: 'curl' | 'powershell' | 'json' | 'lista';
	status: number | null;
	httpVersion: string | null;
	headers: Header[];
	/** Respuestas anteriores (redirecciones de `curl -L`). */
	previous: { status: number; location: string | null }[];
	warnings: string[];
}

const TOKEN = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;
const STATUS_LINE = /^HTTP\/(\d(?:\.\d)?)\s+(\d{3})\b/i;
const ANSI = /\u001b\[[0-9;]*m/g;

interface Block {
	status: number | null;
	version: string | null;
	headers: Header[];
}

const clean = (headers: Header[]): Header[] => 
	// El JSON puede traer saltos de línea dentro de un valor: en una cabecera no existen.
	headers.map((h) => ({ name: h.name, value: redactHeader(h.name, h.value.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim()) }));

export function parsePasted(input: string): Result<PastedResponse> {
	if (input.length > MAX_PASTE) return fail('El texto es demasiado largo (máximo 256 KB). Pega solo las cabeceras de una respuesta.');
	const text = input.replace(/^\uFEFF/, '').replace(ANSI, '').replace(/\r\n?/g, '\n');
	if (text.trim() === '') return fail('Pega las cabeceras de la respuesta.');
	const parsed = parseJson(text) ?? parsePowerShell(text) ?? parseLines(text);
	if (parsed.headers.length === 0) {
		return fail('No hemos encontrado cabeceras. Pega líneas como «Strict-Transport-Security: max-age=31536000» o la salida de curl -I.');
	}
	parsed.headers = clean(parsed.headers);
	return ok(parsed);
}

// ---------- JSON (Firefox: «Copiar todo») ----------

function parseJson(text: string): PastedResponse | null {
	if (!/^\s*[{[]/.test(text)) return null;
	let data: unknown;
	try {
		data = JSON.parse(text);
	} catch {
		return null;
	}
	const headers: Header[] = [];
	const push = (name: unknown, value: unknown) => {
		if (typeof name !== 'string' || !TOKEN.test(name)) return;
		for (const v of Array.isArray(value) ? value : [value]) {
			if (typeof v === 'string' || typeof v === 'number') headers.push({ name, value: String(v) });
		}
	};
	const readList = (list: unknown[]) => {
		for (const item of list) {
			if (item && typeof item === 'object' && 'name' in item && 'value' in item) push(item.name, item.value);
		}
	};
	if (Array.isArray(data)) readList(data);
	else if (data && typeof data === 'object') {
		const entries = Object.entries(data);
		// Firefox agrupa por secciones: nos quedamos con las de la respuesta.
		const section = entries.find(([k, v]) => /response|respuesta/i.test(k) && v && typeof v === 'object') ?? entries.find(([, v]) => v && typeof v === 'object' && 'headers' in v);
		const inner = section?.[1] as { headers?: unknown } | undefined;
		if (inner && Array.isArray(inner.headers)) readList(inner.headers);
		else for (const [k, v] of entries) push(k, v);
	}
	return { format: 'json', status: null, httpVersion: null, headers, previous: [], warnings: [] };
}

// ---------- PowerShell ----------

const TRUNCATED = /(?:…|\.\.\.)\}?$/;

/** «{valor}» → «valor» (PowerShell 7 escribe los valores como listas). */
const unbrace = (value: string) => {
	const v = value.trim();
	return v.startsWith('{') && v.endsWith('}') ? v.slice(1, -1) : v;
};

function powerShellHeaders(pairs: Header[]): PastedResponse {
	const headers: Header[] = [];
	const truncated: string[] = [];
	for (const { name, value } of pairs) {
		if (!TOKEN.test(name)) continue;
		if (TRUNCATED.test(value.trim())) truncated.push(name);
		const plain = unbrace(value);
		// Varias cookies salen en la misma celda, separadas por comas (las fechas también llevan coma).
		const values = name.toLowerCase() === 'set-cookie' ? plain.split(/,\s*(?=[^;,=\s]+=)/) : [plain];
		for (const v of values) headers.push({ name, value: v.trim() });
	}
	const warnings = truncated.length
		? [`PowerShell ha recortado estos valores: ${truncated.join(', ')}. El resultado no será fiable: usa el comando de la guía, que los muestra enteros.`]
		: [];
	return { format: 'powershell', status: null, httpVersion: null, headers, previous: [], warnings };
}

function parsePowerShell(text: string): PastedResponse | null {
	const lines = text.split('\n');

	// Tabla: «Key   Value» y una línea de guiones que marca las columnas.
	const ruler = lines.findIndex((l, i) => /^\s*-+\s+-+\s*$/.test(l) && /^\s*(Key|Clave|Name|Nombre)\s+(Value|Valor)\s*$/i.test(lines[i - 1] ?? ''));
	if (ruler > 0) {
		const head = lines[ruler - 1];
		const start = head.search(/\S/);
		const column = head.search(/(Value|Valor)\s*$/i);
		const pairs: Header[] = [];
		for (const line of lines.slice(ruler + 1)) {
			if (line.trim() === '') continue;
			const key = line.slice(start, column).trim();
			// Al pegar se pueden perder espacios: si la columna no cuadra, se corta en el primer hueco.
			if (key !== '' && !TOKEN.test(key)) {
				const m = line.trim().match(/^(\S+)\s+(.*)$/);
				if (m) pairs.push({ name: m[1], value: m[2] });
			} else if (key === '') {
				// Continuación de un valor partido (Format-Table -Wrap).
				const last = pairs[pairs.length - 1];
				if (last) last.value += line.slice(column).trimEnd();
			} else pairs.push({ name: key, value: line.slice(column).trimEnd() });
		}
		return powerShellHeaders(pairs);
	}

	// Lista: «Key   : X» / «Value : {Y}».
	if (/^\s*Key\s+:\s/m.test(text) && /^\s*Value\s+:\s/m.test(text)) {
		const pairs: Header[] = [];
		for (const line of lines) {
			const m = line.match(/^\s*(Key|Value)\s+:\s?(.*)$/);
			const last = pairs[pairs.length - 1];
			if (m?.[1] === 'Key') pairs.push({ name: m[2].trim(), value: '' });
			else if (m && last) last.value = m[2].trim();
			else if (!m && last && line.trim() !== '') last.value += line.trim();
		}
		return powerShellHeaders(pairs);
	}
	return null;
}

// ---------- curl, herramientas de desarrollo y lista simple ----------

function parseLines(text: string): PastedResponse {
	let lines = text.split('\n');
	// curl -v: solo interesan las líneas de la respuesta («< »).
	if (lines.some((l) => /^< HTTP\//i.test(l))) lines = lines.filter((l) => l.startsWith('<')).map((l) => l.replace(/^< ?/, ''));

	const blocks: Block[] = [{ status: null, version: null, headers: [] }];
	const ignored: string[] = [];
	let sawStatus = false;
	/** Tras la línea en blanco que cierra las cabeceras viene el cuerpo (`curl -i`): se descarta sin leerlo. */
	let closed = false;
	/** Nombre a la espera de su valor en la línea siguiente (copia del panel de Chrome). */
	let pendingName: string | null = null;

	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		const current = blocks[blocks.length - 1];
		const trimmed = line.trim();
		if (trimmed === '') {
			pendingName = null;
			if (sawStatus && current.headers.length > 0) closed = true;
			continue;
		}

		const status = trimmed.match(STATUS_LINE);
		if (status) {
			closed = false;
			sawStatus = true;
			blocks.push({ status: Number(status[2]), version: status[1], headers: [] });
			pendingName = null;
			continue;
		}

		if (closed) continue;

		if (pendingName !== null) {
			current.headers.push({ name: pendingName, value: trimmed });
			pendingName = null;
			continue;
		}

		// Pseudocabeceras de HTTP/2 («:status: 200» o «:status» y el valor debajo).
		const pseudo = trimmed.match(/^:([a-z]+):?\s*(.*)$/);
		if (pseudo) {
			const value = pseudo[2] || (lines[++i] ?? '').trim();
			if (pseudo[1] === 'status' && /^\d{3}/.test(value)) current.status = Number(value.slice(0, 3));
			continue;
		}

		// Línea plegada: continúa el valor anterior.
		const last = current.headers[current.headers.length - 1];
		if (/^[ \t]/.test(line) && last && !/^\s*[A-Za-z0-9-]+:\s/.test(line)) {
			last.value = `${last.value} ${trimmed}`.trim();
			continue;
		}

		const colon = trimmed.indexOf(':');
		const name = colon > 0 ? trimmed.slice(0, colon).trim() : '';
		if (colon > 0 && TOKEN.test(name)) {
			const value = trimmed.slice(colon + 1).trim();
			const next = (lines[i + 1] ?? '').trim();
			// «nombre:» con el valor en la línea siguiente.
			if (value === '' && next !== '' && !STATUS_LINE.test(next) && !/^[A-Za-z][A-Za-z0-9-]*:(\s|$)/.test(next)) pendingName = name;
			else current.headers.push({ name, value });
			continue;
		}

		// «nombre» solo en su línea y el valor en la siguiente.
		const next = (lines[i + 1] ?? '').trim();
		if (/^[A-Za-z][A-Za-z0-9]*(-[A-Za-z0-9]+)+$|^(server|date|etag|vary|via|age|expires|location|link|allow|pragma)$/i.test(trimmed) && next !== '') {
			pendingName = trimmed;
			continue;
		}
		ignored.push(trimmed);
	}

	const useful = blocks.filter((b) => b.headers.length > 0 || b.status !== null);
	const final = useful[useful.length - 1] ?? blocks[0];
	const warnings: string[] = [];
	const previous = useful
		.slice(0, -1)
		// 1xx y la respuesta de un proxy (200 sin cabeceras) no son redirecciones.
		.filter((b) => b.status !== null && b.status >= 300 && b.status < 400)
		.map((b) => ({ status: b.status!, location: b.headers.find((h) => h.name.toLowerCase() === 'location')?.value ?? null }));
	if (useful.length > 1) warnings.push(`Hay ${useful.length} respuestas en el texto. Analizamos la última.`);
	if (ignored.length > 0) warnings.push(ignored.length === 1 ? 'Hemos ignorado una línea que no es una cabecera.' : `Hemos ignorado ${ignored.length} líneas que no son cabeceras.`);
	return { format: sawStatus ? 'curl' : 'lista', status: final.status, httpVersion: final.version, headers: final.headers, previous, warnings };
}
