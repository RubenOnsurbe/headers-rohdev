import { POINTS } from '../../data/scoring';
import { analyzeCsp, type CspIssueId } from '../csp';
import { getJoined } from '../response';
import { result, type Check } from './types';

const COST: Partial<Record<CspIssueId, number>> = {
	'no-script-control': POINTS.csp.noScriptControl,
	'inline-script': POINTS.csp.inlineScript,
	'wildcard-script': POINTS.csp.wildcardScript,
	'eval-script': POINTS.csp.evalScript,
	'no-default-src': POINTS.csp.noDefaultSrc,
	cdn: POINTS.csp.cdn,
	'object-src': POINTS.csp.objectSrc,
	'base-uri': POINTS.csp.baseUri,
	'insecure-source': POINTS.csp.insecureSource,
	'inline-style': POINTS.csp.inlineStyle,
};

export const csp: Check = (ctx) => {
	const base = { id: 'csp' as const, title: 'Content-Security-Policy', max: POINTS.csp.max };
	const analysis = analyzeCsp(ctx);
	if (analysis.enforced.length === 0) {
		const reportOnly = getJoined(ctx, 'Content-Security-Policy-Report-Only');
		if (reportOnly !== null) {
			return result({
				...base,
				status: 'improvable',
				value: reportOnly,
				explanation: 'Solo hay Content-Security-Policy-Report-Only: avisa de lo que bloquearía, pero no bloquea nada. Es un buen paso intermedio y todavía no puntúa.',
				recommendation: 'Cuando lleves un tiempo sin avisos inesperados, envía la misma política en Content-Security-Policy.',
			});
		}
		return result({
			...base,
			status: 'missing',
			value: null,
			explanation: 'Sin CSP, si alguien consigue inyectar un script en tu página, el navegador lo ejecuta sin más.',
			recommendation: "Empieza con una política sencilla en modo Report-Only, como default-src 'self'; object-src 'none'; base-uri 'self', y revisa qué recursos carga tu web.",
		});
	}

	const counted = analysis.effective.filter((i) => i.severity !== 'info');
	const points = Math.max(0, POINTS.csp.max - counted.reduce((sum, i) => sum + (COST[i.id] ?? 0), 0));
	const danger = counted.some((i) => i.severity === 'danger');
	const details = counted.map((i) => i.message);
	if (analysis.enforced.length > 1) details.unshift(`Hay ${analysis.enforced.length} políticas y se aplican todas a la vez: un recurso tiene que cumplirlas todas, así que gana la más restrictiva.`);
	return result({
		...base,
		status: counted.length === 0 ? 'ok' : danger ? 'danger' : 'improvable',
		value: getJoined(ctx, 'Content-Security-Policy'),
		points,
		bonus: analysis.strictDynamic ? POINTS.csp.strictDynamic : 0,
		details,
		explanation:
			counted.length === 0
				? 'Limita de dónde se pueden cargar scripts y otros recursos, y no tiene huecos conocidos.'
				: danger
					? 'Hay una política, pero deja un hueco importante para ejecutar scripts ajenos.'
					: 'Limita los recursos que carga la página, con detalles por mejorar.',
		recommendation: counted.length ? [...new Set(counted.map((i) => i.recommendation))].join(' ') : null,
	});
};
