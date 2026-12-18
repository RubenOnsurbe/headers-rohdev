/** Punto de entrada del análisis: el mismo para los dos modos, siempre en el navegador. */
import { runChecks } from './checks';
import type { CheckResult } from './checks/types';
import { cookieIssues, parseSetCookie, type Cookie, type CookieIssue } from './cookies';
import { analyzeCsp, type CspAnalysis } from './csp';
import { getAll, type ResponseContext } from './response';
import { calculateScore, type Score } from './score';

export interface Analysis {
	ctx: ResponseContext;
	checks: CheckResult[];
	score: Score;
	csp: CspAnalysis;
	cookies: { cookie: Cookie; issues: CookieIssue[] }[];
}

export function analyze(ctx: ResponseContext): Analysis {
	const checks = runChecks(ctx);
	return {
		ctx,
		checks,
		score: calculateScore(checks),
		csp: analyzeCsp(ctx),
		cookies: getAll(ctx, 'Set-Cookie')
			.map(parseSetCookie)
			.map((cookie) => ({ cookie, issues: cookieIssues(cookie) })),
	};
}
