/**
 * Del análisis a las cabeceras recomendadas. Los generadores de cada servidor parten de aquí.
 * Todo lo que se escribe en un fragmento es de una lista cerrada o ha pasado `isSafeValue`:
 * los valores los controla la web analizada y no pueden romper la sintaxis del fragmento.
 */
import type { Analysis } from '../analyze';
import type { CheckId } from '../checks/types';
import { revealingHeaders } from '../checks/disclosure';
import { obsoleteHeaders } from '../checks/obsolete';
import { findDirective } from '../csp';

export interface PlannedHeader {
	name: string;
	value: string;
	/** Ya estaba, con otro valor: hay que sustituirla, no añadir otra. */
	replaces: boolean;
}

export interface Plan {
	headers: PlannedHeader[];
	/** Nombres de cabeceras que conviene quitar. */
	remove: string[];
	/** Qué revisar antes de aplicar, en español. */
	notes: string[];
}

export interface Snippet {
	label: string;
	filename: string;
	content: string;
	notes: string[];
}

export type CspMode = 'report-only' | 'enforce';

export const STARTER_CSP = "default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'";

/** Sin comillas dobles, barras, `$`, acentos graves ni caracteres de control. */
export const isSafeValue = (value: string) => value.length <= 4096 && /^[\x20-\x7e]+$/.test(value) && !/["\\$`<>{}]/.test(value);
const isSafeName = (name: string) => /^[A-Za-z0-9-]{1,64}$/.test(name);

function planCsp(analysis: Analysis, mode: CspMode, plan: Plan): void {
	const { enforced, reportOnly } = analysis.csp;
	const missing = enforced.length === 0;
	const name = mode === 'enforce' ? 'Content-Security-Policy' : 'Content-Security-Policy-Report-Only';
	if (missing) {
		const draft = reportOnly[0]?.policy.raw;
		// Si ya hay una política en pruebas, se parte de ella (salvo que lleve nonces, que cambian en cada respuesta).
		const reuse = draft !== undefined && isSafeValue(draft) && !/'nonce-/i.test(draft);
		plan.headers.push({ name, value: reuse ? draft : STARTER_CSP, replaces: reuse && mode === 'report-only' });
		plan.notes.push('La CSP es un punto de partida conservador. Revisa qué recursos carga tu web antes de aplicarla. Empieza con Content-Security-Policy-Report-Only.');
		return;
	}
	const policy = enforced[0].policy;
	if (enforced.length > 1) {
		plan.notes.push('Tu web envía varias CSP a la vez. Corrígelas donde se generan: no incluimos ninguna para no mezclarlas.');
		return;
	}
	if (/'nonce-/i.test(policy.raw) || !isSafeValue(policy.raw)) {
		plan.notes.push('Tu CSP lleva nonces o caracteres especiales y tiene que generarla tu aplicación: haz ahí los cambios que indica la pestaña CSP.');
		return;
	}
	const extra: string[] = [];
	if (!findDirective(policy, 'default-src')) extra.push("default-src 'self'");
	if (!findDirective(policy, 'object-src')) extra.push("object-src 'none'");
	if (!findDirective(policy, 'base-uri')) extra.push("base-uri 'self'");
	if (!findDirective(policy, 'frame-ancestors')) extra.push("frame-ancestors 'self'");
	plan.headers.push({ name, value: [policy.raw.replace(/[;\s]+$/, ''), ...extra].join('; '), replaces: mode === 'enforce' });
	plan.notes.push(
		`Partimos de tu CSP actual${extra.length ? ' y añadimos lo que falta' : ''}. Lo que hay que quitar, como 'unsafe-inline' o los comodines, lo dejamos en tus manos para no romper la web: míralo en la pestaña CSP.`,
	);
	if (mode === 'report-only') plan.notes.push('Deja la Content-Security-Policy que ya tienes mientras pruebas la nueva en Report-Only.');
}

export function buildPlan(analysis: Analysis, mode: CspMode = 'report-only'): Plan {
	const plan: Plan = { headers: [], remove: [], notes: [] };
	const byId = new Map(analysis.checks.map((c) => [c.id, c]));
	const failing = (id: CheckId) => !['ok', 'info'].includes(byId.get(id)?.status ?? 'ok');
	const present = (name: string) => analysis.ctx.headers.some((h) => h.name.toLowerCase() === name.toLowerCase());
	const add = (name: string, value: string) => plan.headers.push({ name, value, replaces: present(name) });

	if (failing('transport')) plan.notes.push('Primero, sirve la web por HTTPS y redirige HTTP a HTTPS. Sin eso, Strict-Transport-Security no tiene efecto.');
	if (failing('hsts')) {
		add('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
		plan.notes.push('Strict-Transport-Security afecta a todos los subdominios y no se puede deshacer rápido. Si alguno no tiene HTTPS, quita includeSubDomains. Para probar, empieza con max-age=300.');
	}
	if (failing('csp')) planCsp(analysis, mode, plan);
	if (failing('nosniff')) add('X-Content-Type-Options', 'nosniff');
	if (failing('clickjacking')) {
		if (analysis.csp.enforced.some((p) => findDirective(p.policy, 'frame-ancestors'))) {
			plan.notes.push("Tu CSP lleva un frame-ancestors abierto, que anula X-Frame-Options: cámbialo a 'self' o a los dominios que necesites.");
		} else add('X-Frame-Options', 'SAMEORIGIN');
	}
	if (failing('referrer')) add('Referrer-Policy', 'strict-origin-when-cross-origin');
	if (failing('permissions')) {
		add('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
		plan.notes.push('Si tu web usa la cámara, el micrófono, la ubicación o pagos, cambia () por (self) en esa capacidad.');
	}
	if (failing('coop')) {
		add('Cross-Origin-Opener-Policy', 'same-origin');
		plan.notes.push('Si abres ventanas de pago o de inicio de sesión de terceros, usa same-origin-allow-popups en Cross-Origin-Opener-Policy.');
	}

	const remove = [...revealingHeaders(analysis.ctx), ...obsoleteHeaders(analysis.ctx)].map((h) => h.name).filter(isSafeName);
	plan.remove = [...new Map(remove.map((n) => [n.toLowerCase(), n])).values()];
	if (failing('cookies')) plan.notes.push('Las cookies se corrigen en la aplicación que las crea, no aquí: añade Secure, HttpOnly y SameSite.');
	if (failing('cors')) plan.notes.push('El CORS depende de tu aplicación: revisa dónde se envía Access-Control-Allow-Origin y limita los orígenes.');
	return plan;
}

export const isEmpty = (plan: Plan) => plan.headers.length === 0 && plan.remove.length === 0;
export const removesServer = (plan: Plan) => plan.remove.some((n) => n.toLowerCase() === 'server');
/** Las que se pueden quitar con una regla normal (Server va aparte en todos los servidores). */
export const plainRemovals = (plan: Plan) => plan.remove.filter((n) => n.toLowerCase() !== 'server');
