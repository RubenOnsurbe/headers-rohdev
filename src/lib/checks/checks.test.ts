import { describe, expect, it } from 'vitest';
import type { Header } from '../response';
import { runChecks } from './index';
import type { CheckId, CheckStatus } from './types';

const headers = (text: string): Header[] =>
	text
		.split('\n')
		.filter(Boolean)
		.map((l) => ({ name: l.slice(0, l.indexOf(':')), value: l.slice(l.indexOf(':') + 1).trim() }));
const check = (id: CheckId, text: string, https = true) => runChecks({ headers: headers(text), https }).find((c) => c.id === id)!;

type Case = [id: CheckId, text: string, status: CheckStatus, net: number];
const CSP = 'Content-Security-Policy: ';
const HSTS = 'Strict-Transport-Security: ';

describe('comprobaciones', () => {
	it.each<Case>([
		['hsts', `${HSTS}max-age=31536000; includeSubDomains`, 'ok', 20],
		['hsts', `${HSTS}max-age=63072000; includeSubDomains; preload`, 'ok', 22],
		['hsts', `${HSTS}max-age=15552000`, 'improvable', 17],
		['hsts', `${HSTS}max-age=15551999`, 'improvable', 8],
		['hsts', `${HSTS}max-age=0`, 'danger', 0],
		['hsts', `${HSTS}includeSubDomains`, 'missing', 0],
		['hsts', '', 'missing', 0],
		['csp', `${CSP}default-src 'none'; base-uri 'none'`, 'ok', 35],
		['csp', `${CSP}script-src 'unsafe-inline' *`, 'danger', 0],
		['csp', `${CSP}default-src 'self'; base-uri 'self'`, 'improvable', 32],
		['csp', `Content-Security-Policy-Report-Only: default-src 'none'`, 'improvable', 0],
		['csp', '', 'missing', 0],
		['nosniff', 'X-Content-Type-Options: nosniff', 'ok', 10],
		['nosniff', 'X-Content-Type-Options: sniff', 'missing', 0],
		['clickjacking', `${CSP}frame-ancestors 'self'`, 'ok', 10],
		['clickjacking', 'X-Frame-Options: deny', 'ok', 10],
		['clickjacking', `${CSP}frame-ancestors *\nX-Frame-Options: DENY`, 'improvable', 0],
		['clickjacking', 'X-Frame-Options: DENY\nX-Frame-Options: SAMEORIGIN', 'improvable', 5],
		['clickjacking', 'X-Frame-Options: ALLOW-FROM https://example.com', 'missing', 0],
		['clickjacking', `Content-Security-Policy-Report-Only: frame-ancestors 'none'`, 'missing', 0],
		['referrer', 'Referrer-Policy: no-referrer', 'ok', 10],
		['referrer', 'Referrer-Policy: no-referrer, strict-origin-when-cross-origin', 'ok', 10],
		['referrer', 'Referrer-Policy: origin', 'improvable', 6],
		['referrer', 'Referrer-Policy: no-referrer-when-downgrade', 'improvable', 3],
		['referrer', 'Referrer-Policy: unsafe-url', 'danger', 0],
		['referrer', '', 'missing', 0],
		['permissions', 'Permissions-Policy: camera=(), microphone=(self "https://a.example.com"), geolocation=()', 'ok', 10],
		['permissions', 'Permissions-Policy: camera=()', 'improvable', 5],
		['permissions', 'Permissions-Policy: camera=*, microphone=(), geolocation=()', 'improvable', 3],
		['permissions', 'Permissions-Policy: interest-cohort=()', 'improvable', 0],
		['permissions', "Permissions-Policy: camera 'none'", 'missing', 0],
		['coop', 'Cross-Origin-Opener-Policy: same-origin; report-to="x"', 'ok', 5],
		['coop', 'Cross-Origin-Opener-Policy: unsafe-none', 'improvable', 0],
		['corp', 'Cross-Origin-Resource-Policy: same-origin', 'ok', 3],
		['corp', '', 'info', 0],
		['coep', 'Cross-Origin-Embedder-Policy: require-corp', 'ok', 2],
		['coep', '', 'info', 0],
		['cookies', 'Set-Cookie: a=b; Secure; HttpOnly; SameSite=Lax', 'ok', 0],
		['cookies', 'Set-Cookie: tema=b; Secure; HttpOnly', 'improvable', -2],
		['cookies', 'Set-Cookie: PHPSESSID=b', 'danger', -9],
		['cookies', 'Set-Cookie: a=b\nSet-Cookie: c=d', 'improvable', -15],
		['cookies', '', 'info', 0],
		['cors', '', 'ok', 0],
		['cors', 'Access-Control-Allow-Origin: *', 'info', 0],
		['cors', 'Access-Control-Allow-Origin: *\nAccess-Control-Allow-Credentials: true', 'danger', -20],
		['cors', 'Access-Control-Allow-Origin: https://prueba.example\nAccess-Control-Allow-Credentials: true', 'danger', -20],
		['cors', 'Access-Control-Allow-Origin: https://prueba.example', 'danger', -10],
		['cors', 'Access-Control-Allow-Origin: null', 'danger', -10],
		['cors', 'Access-Control-Allow-Origin: https://app.example.com', 'info', 0],
		['disclosure', 'Server: nginx', 'ok', 0],
		['disclosure', 'Server: nginx/1.18.0', 'improvable', -2],
		['disclosure', 'Server: Microsoft-IIS/10.0\nX-Powered-By: ASP.NET\nX-AspNet-Version: 4.0.30319', 'improvable', -5],
		['obsolete', 'X-XSS-Protection: 0', 'ok', 0],
		['obsolete', 'X-XSS-Protection: 1; mode=block\nExpect-CT: max-age=0', 'improvable', -2],
		['cache', 'Set-Cookie: sid=x\nCache-Control: no-store', 'info', 0],
	])('%s: %s → %s', (id, text, status, net) => {
		const r = check(id, text);
		expect(r.status).toBe(status);
		expect(r.points + r.bonus - r.penalty).toBe(net);
	});

	it('por HTTP, HSTS no cuenta y se penaliza', () => {
		expect(check('hsts', `${HSTS}max-age=31536000`, false)).toMatchObject({ status: 'missing', points: 0 });
		expect(check('transport', '', false)).toMatchObject({ status: 'danger', penalty: 20 });
	});

	it('lo que falla siempre trae una recomendación', () => {
		for (const c of runChecks({ headers: [], https: false })) {
			if (c.status === 'missing' || c.status === 'danger') expect(c.recommendation).toBeTruthy();
		}
	});
});
