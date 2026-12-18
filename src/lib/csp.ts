/** Lectura y análisis de la Content-Security-Policy. */
import { getAll, type ResponseContext } from './response';

export interface Directive {
	name: string;
	sources: string[];
}

export interface Policy {
	raw: string;
	directives: Directive[];
	/** Directivas repetidas: el navegador solo usa la primera. */
	duplicated: string[];
}

export type CspIssueId =
	| 'no-script-control'
	| 'inline-script'
	| 'wildcard-script'
	| 'eval-script'
	| 'no-default-src'
	| 'cdn'
	| 'object-src'
	| 'base-uri'
	| 'insecure-source'
	| 'inline-style'
	| 'frame-ancestors'
	| 'syntax';

export interface CspIssue {
	id: CspIssueId;
	severity: 'danger' | 'warn' | 'info';
	directive: string | null;
	message: string;
	recommendation: string;
}

export interface PolicyAnalysis {
	policy: Policy;
	reportOnly: boolean;
	issues: CspIssue[];
	/** 'strict-dynamic' acompañado de nonces o hashes. */
	strictDynamic: boolean;
}

export interface CspAnalysis {
	enforced: PolicyAnalysis[];
	reportOnly: PolicyAnalysis[];
	/**
	 * Avisos que siguen en pie con todas las políticas aplicadas a la vez:
	 * si una sola política evita el problema, el navegador ya lo bloquea.
	 */
	effective: CspIssue[];
	strictDynamic: boolean;
}

/** Para qué sirve cada directiva, en lenguaje claro. */
export const DIRECTIVE_HELP: Record<string, string> = {
	'default-src': 'Valor por defecto para lo que no tenga su propia directiva.',
	'script-src': 'De dónde se puede cargar y ejecutar JavaScript.',
	'script-src-elem': 'De dónde se pueden cargar las etiquetas <script>.',
	'script-src-attr': 'Si se permiten scripts en atributos como onclick.',
	'style-src': 'De dónde se pueden cargar estilos.',
	'style-src-elem': 'De dónde se pueden cargar hojas de estilo y etiquetas <style>.',
	'style-src-attr': 'Si se permiten estilos en el atributo style.',
	'img-src': 'De dónde se pueden cargar imágenes.',
	'font-src': 'De dónde se pueden cargar fuentes.',
	'connect-src': 'A dónde puede conectarse el código (fetch, XHR, WebSocket).',
	'media-src': 'De dónde se pueden cargar audio y vídeo.',
	'object-src': 'Complementos como <object> y <embed>. Lo normal es bloquearlos.',
	'frame-src': 'Qué páginas se pueden incrustar en un <iframe>.',
	'child-src': 'Qué se puede usar en iframes y workers.',
	'worker-src': 'De dónde se pueden cargar workers.',
	'manifest-src': 'De dónde se puede cargar el manifiesto de la aplicación.',
	'base-uri': 'Qué direcciones puede usar la etiqueta <base>.',
	'form-action': 'A dónde pueden enviarse los formularios.',
	'frame-ancestors': 'Quién puede incrustar esta página en un iframe.',
	'upgrade-insecure-requests': 'Convierte las peticiones http:// en https://.',
	'block-all-mixed-content': 'Obsoleta: los navegadores ya bloquean el contenido mixto.',
	'report-uri': 'A dónde se envían los avisos (obsoleta, la sustituye report-to).',
	'report-to': 'Grupo al que se envían los avisos.',
	'require-trusted-types-for': 'Exige Trusted Types, que evitan muchos XSS en el DOM.',
	'trusted-types': 'Qué políticas de Trusted Types se admiten.',
	sandbox: 'Aplica a la página las restricciones de un iframe con sandbox.',
};

/** Servicios donde cualquiera puede publicar código, o con JSONP conocido. */
const OPEN_HOSTS = [
	'cdn.jsdelivr.net',
	'unpkg.com',
	'cdnjs.cloudflare.com',
	'ajax.googleapis.com',
	'storage.googleapis.com',
	'raw.githubusercontent.com',
	'esm.sh',
	'cdn.skypack.dev',
	'cdn.statically.io',
	'rawcdn.githack.com',
	'github.io',
	'cloudfront.net',
	'amazonaws.com',
	'blob.core.windows.net',
	'azureedge.net',
	'herokuapp.com',
	'vercel.app',
	'netlify.app',
	'pages.dev',
	'workers.dev',
	'web.app',
	'firebaseapp.com',
	'googleapis.com',
];
/** En estos, un subdominio concreto es de un solo cliente: el aviso es solo para comodines. */
const SHARED_SUFFIXES = new Set(['github.io', 'cloudfront.net', 'amazonaws.com', 'blob.core.windows.net', 'azureedge.net', 'herokuapp.com', 'vercel.app', 'netlify.app', 'pages.dev', 'workers.dev', 'web.app', 'firebaseapp.com', 'googleapis.com']);

const KEYWORDS = ['self', 'none', 'unsafe-inline', 'unsafe-eval', 'unsafe-hashes', 'strict-dynamic', 'report-sample', 'wasm-unsafe-eval'];
const isNonceOrHash = (s: string) => /^'(nonce-|sha(256|384|512)-)/i.test(s);

/** Una cabecera puede traer varias políticas separadas por comas. */
export function parsePolicies(value: string): Policy[] {
	return value
		.split(',')
		.map((raw) => raw.trim())
		.filter((raw) => raw !== '')
		.map((raw) => {
			const directives: Directive[] = [];
			const duplicated: string[] = [];
			for (const part of raw.split(';')) {
				const [name, ...sources] = part.trim().split(/\s+/);
				if (!name) continue;
				const lower = name.toLowerCase();
				if (directives.some((d) => d.name === lower)) duplicated.push(lower);
				else directives.push({ name: lower, sources });
			}
			return { raw, directives, duplicated };
		});
}

export const findDirective = (policy: Policy, ...names: string[]): Directive | null => {
	for (const name of names) {
		const found = policy.directives.find((d) => d.name === name);
		if (found) return found;
	}
	return null;
};

const has = (d: Directive | null, source: string) => d?.sources.some((s) => s.toLowerCase() === source) ?? false;
/** Vacía o 'none': no permite nada. */
export const allowsNothing = (d: Directive) => d.sources.length === 0 || (d.sources.length === 1 && d.sources[0].toLowerCase() === "'none'");

const isWildcard = (source: string) => /^(\*|(https?|wss?|data|blob|filesystem):|https?:\/\/\*)$/i.test(source);

function openHost(source: string): string | null {
	const host = source.toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/[:/].*$/, '');
	for (const open of OPEN_HOSTS) {
		if (host === open) return open;
		if (SHARED_SUFFIXES.has(open) && (host === `*.${open}` || (host.startsWith('*.') && host.endsWith(`.${open}`)))) return open;
	}
	return null;
}

export function analyzePolicy(policy: Policy, reportOnly = false): PolicyAnalysis {
	const issues: CspIssue[] = [];
	const add = (id: CspIssueId, severity: CspIssue['severity'], directive: string | null, message: string, recommendation: string) =>
		issues.push({ id, severity, directive, message, recommendation });

	const scripts = findDirective(policy, 'script-src', 'default-src');
	const elem = findDirective(policy, 'script-src-elem', 'script-src', 'default-src');
	const attr = findDirective(policy, 'script-src-attr', 'script-src', 'default-src');
	const strictDynamic = (has(elem, "'strict-dynamic'") && elem?.sources.some(isNonceOrHash)) ?? false;

	if (!scripts && !elem) {
		add(
			'no-script-control',
			'danger',
			null,
			'No hay ni script-src ni default-src: la política no limita el JavaScript.',
			"Añade default-src 'self' y, si hace falta, un script-src propio.",
		);
	} else {
		// Con nonces, hashes o 'strict-dynamic', el navegador ignora 'unsafe-inline'.
		const inlineIn = [elem, attr].find((d) => d && has(d, "'unsafe-inline'") && !d.sources.some(isNonceOrHash) && !has(d, "'strict-dynamic'"));
		if (inlineIn) {
			add(
				'inline-script',
				'danger',
				inlineIn.name,
				`${inlineIn.name} permite 'unsafe-inline': un script inyectado en la página se ejecuta, que es justo lo que la CSP debería evitar.`,
				"Saca los scripts en línea a archivos, o márcalos con nonces o hashes, y quita 'unsafe-inline'.",
			);
		}
		if (has(scripts, "'unsafe-eval'")) {
			add(
				'eval-script',
				'warn',
				scripts!.name,
				`${scripts!.name} permite 'unsafe-eval': se puede ejecutar texto como código con eval().`,
				"Quita 'unsafe-eval'. Si lo pide una librería, busca una versión compatible con CSP ('wasm-unsafe-eval' basta para WebAssembly).",
			);
		}
		// 'strict-dynamic' hace que se ignoren los orígenes por dominio y esquema.
		if (elem && !has(elem, "'strict-dynamic'")) {
			const wild = elem.sources.filter(isWildcard);
			if (wild.length) {
				add(
					'wildcard-script',
					'danger',
					elem.name,
					`${elem.name} permite ${wild.join(', ')}: se puede cargar código desde casi cualquier sitio.`,
					'Cambia el comodín por los dominios concretos que usas.',
				);
			}
			const open = [...new Set(elem.sources.filter((s) => !isWildcard(s) && openHost(s)))];
			if (open.length) {
				add(
					'cdn',
					'warn',
					elem.name,
					`${elem.name} permite ${open.join(', ')}. Ahí puede publicar código cualquiera, así que un atacante podría usarlo para saltarse la CSP.`,
					'Aloja esas librerías en tu dominio, o usa nonces o hashes.',
				);
			}
		}
	}

	if (!findDirective(policy, 'default-src') && (scripts || elem)) {
		add('no-default-src', 'warn', null, 'Falta default-src: lo que no tenga su propia directiva queda abierto.', "Añade default-src 'self' (o 'none' y abre solo lo que uses).");
	}

	const object = findDirective(policy, 'object-src', 'default-src');
	if (!object || !allowsNothing(object)) {
		add('object-src', 'warn', object?.name ?? null, "object-src no es 'none': se podrían cargar complementos con <object> o <embed>.", "Añade object-src 'none'.");
	}
	// base-uri no hereda de default-src.
	if (!findDirective(policy, 'base-uri')) {
		add('base-uri', 'warn', null, 'Falta base-uri: una etiqueta <base> inyectada cambiaría a dónde apuntan tus rutas relativas.', "Añade base-uri 'self' (o 'none').");
	}
	if (!findDirective(policy, 'frame-ancestors')) {
		add(
			'frame-ancestors',
			'info',
			null,
			'Falta frame-ancestors, que decide quién puede incrustar tu página. No hereda de default-src. Se puntúa en «Clickjacking».',
			"Añade frame-ancestors 'none', o 'self' si incrustas tus propias páginas.",
		);
	}

	const style = findDirective(policy, 'style-src-elem', 'style-src', 'default-src');
	if (style && has(style, "'unsafe-inline'") && !style.sources.some(isNonceOrHash)) {
		add('inline-style', 'warn', style.name, `${style.name} permite 'unsafe-inline': se pueden inyectar estilos. Es menos grave que en scripts.`, 'Si puedes, pasa los estilos en línea a archivos o usa nonces.');
	}

	const insecure = policy.directives.flatMap((d) => d.sources.filter((s) => /^http:\/\//i.test(s)).map((s) => `${s} (${d.name})`));
	if (insecure.length) {
		add('insecure-source', 'warn', null, `Hay orígenes sin cifrar: ${insecure.join(', ')}.`, 'Cámbialos a https://.');
	}

	// Errores de escritura frecuentes: informativos, porque el navegador los ignora.
	for (const d of policy.directives) {
		if (!(d.name in DIRECTIVE_HELP)) {
			add('syntax', 'info', d.name, `«${d.name}» no es una directiva conocida: el navegador la ignora.`, 'Revisa si está mal escrita o falta un punto y coma.');
		}
		const unquoted = d.sources.filter((s) => KEYWORDS.includes(s.toLowerCase()) || /^(nonce-|sha(256|384|512)-)/i.test(s));
		if (unquoted.length && d.name in DIRECTIVE_HELP && d.name.includes('-')) {
			add('syntax', 'info', d.name, `${d.name}: faltan las comillas simples en ${unquoted.join(', ')}. Sin ellas se entiende como un dominio.`, `Escríbelo así: '${unquoted[0]}'.`);
		}
		if (d.sources.length > 1 && has(d, "'none'")) {
			add('syntax', 'info', d.name, `${d.name} mezcla 'none' con otros orígenes: el navegador ignora 'none'.`, "Deja solo 'none' o solo los orígenes.");
		}
	}
	for (const name of new Set(policy.duplicated)) {
		add('syntax', 'info', name, `${name} está repetida: solo cuenta la primera.`, 'Júntalas en una sola.');
	}

	return { policy, reportOnly, issues, strictDynamic };
}

export function analyzeCsp(ctx: ResponseContext): CspAnalysis {
	const enforced = getAll(ctx, 'Content-Security-Policy').flatMap(parsePolicies).map((p) => analyzePolicy(p));
	const reportOnly = getAll(ctx, 'Content-Security-Policy-Report-Only').flatMap(parsePolicies).map((p) => analyzePolicy(p, true));
	const [first, ...rest] = enforced;
	const effective = first ? first.issues.filter((issue) => issue.id === 'syntax' || rest.every((p) => p.issues.some((i) => i.id === issue.id))) : [];
	return { enforced, reportOnly, effective, strictDynamic: enforced.some((p) => p.strictDynamic) };
}
