import { describe, expect, it } from 'vitest';
import { readUserUrl } from './internal-url';

describe('readUserUrl', () => {
	it('añade https:// si falta', () => {
		expect(readUserUrl('example.com')).toEqual({ ok: true, url: 'https://example.com/' });
		expect(readUserUrl(' http://example.com/a?b=1 ')).toEqual({ ok: true, url: 'http://example.com/a?b=1' });
		expect(readUserUrl('example.com:443')).toEqual({ ok: true, url: 'https://example.com/' });
	});
	it.each(['localhost', 'http://localhost:80', 'servidor', 'nas.local', 'web.lan', 'erp.corp', 'api.internal', '192.168.1.1', '10.0.0.1', 'http://[::1]/', 'http://[fd00::1]/', '127.1', 'http://2130706433/', 'localhost.'])('%s es interna', (input) => {
		expect(readUserUrl(input)).toMatchObject({ ok: false, kind: 'interna' });
	});
	it.each(['', 'ftp://example.com', 'javascript:alert(1)', 'https://a:b@example.com', 'example.com:8080', 'https://exa mple.com'])('%s no es válida', (input) => {
		expect(readUserUrl(input)).toMatchObject({ ok: false, kind: 'formato' });
	});
	it('los dominios propios se bloquean aparte', () => {
		expect(readUserUrl('headers.rohdev.es')).toMatchObject({ ok: false, kind: 'propia' });
	});
});
