import { describe, expect, it } from 'vitest';
import { cookieIssues, parseSetCookie } from './cookies';

const ids = (v: string) => cookieIssues(parseSetCookie(v)).map((i) => i.id);

describe('cookies', () => {
	// Todas las combinaciones de Secure, HttpOnly y SameSite.
	const cases = [true, false].flatMap((secure) =>
		[true, false].flatMap((httpOnly) => (['Strict', 'Lax', 'None', null] as const).map((sameSite) => ({ secure, httpOnly, sameSite }))),
	);
	it.each(cases)('Secure=$secure HttpOnly=$httpOnly SameSite=$sameSite', ({ secure, httpOnly, sameSite }) => {
		const text = ['n=v', secure && 'Secure', httpOnly && 'HttpOnly', sameSite && `SameSite=${sameSite}`].filter(Boolean).join('; ');
		expect(parseSetCookie(text)).toMatchObject({ secure, httpOnly, sameSite });
		const expected = [];
		if (!secure) expected.push(sameSite === 'None' ? 'none-insecure' : 'secure');
		if (!httpOnly) expected.push('httponly');
		if (!sameSite) expected.push('samesite');
		expect(ids(text)).toEqual(expected);
	});
	it('prefijo __Host-', () => {
		const ok = '__Host-s=v; Secure; HttpOnly; SameSite=Lax; Path=/';
		expect(ids(ok)).toEqual([]);
		expect(ids(`${ok}; Domain=example.com`)).toEqual(['prefix']);
		expect(ids(ok.replace('Path=/', 'Path=/app'))).toEqual(['prefix']);
		expect(ids(ok.replace('Secure; ', ''))).toEqual(['secure', 'prefix']);
	});
	it('prefijo __Secure-', () => {
		expect(ids('__Secure-s=v; Secure; HttpOnly; SameSite=Lax')).toEqual([]);
		expect(ids('__Secure-s=v; HttpOnly; SameSite=Lax')).toEqual(['secure', 'prefix']);
	});
	it('no guarda el valor en ningún sitio', () => {
		expect(JSON.stringify(parseSetCookie('sid=secreto; Path=/'))).not.toContain('secreto');
	});
});
