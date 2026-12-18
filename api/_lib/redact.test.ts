import { describe, expect, it } from 'vitest';
import { redactHeaders, redactSetCookie } from './redact.js';

describe('redact', () => {
	it.each([
		['sid=secreto; Path=/; Secure; HttpOnly; SameSite=Lax', 'sid=[oculto]; Path=/; Secure; HttpOnly; SameSite=Lax'],
		['a=secreto=mas; Expires=Sat, 19 Dec 2026 09:00:00 GMT', 'a=[oculto]; Expires=Sat, 19 Dec 2026 09:00:00 GMT'],
		['secreto', '[oculto]'],
		['a="x; secreto"; Secure', 'a=[oculto]; [oculto]; Secure'],
		['a=b; Secure=secreto; otro=secreto', 'a=[oculto]; Secure; [oculto]'],
	])('%s', (input, expected) => expect(redactSetCookie(input)).toBe(expected));
	it('el resto de cabeceras no cambia', () => {
		expect(redactHeaders([['Server', 'nginx'], ['SET-COOKIE', 'a=secreto']])).toEqual([['Server', 'nginx'], ['SET-COOKIE', 'a=[oculto]']]);
	});
});
