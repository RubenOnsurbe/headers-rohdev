import { describe, expect, it } from 'vitest';
import { isPublicIp, validateUrl } from './validate-url.js';

describe('validateUrl', () => {
	it.each(['https://example.com/', 'http://example.com/', 'https://example.com:443/ruta?a=1', 'http://example.com:80', 'https://8.8.8.8/', 'https://[2606:4700:4700::1111]/', 'https://ñandú.es/'])('acepta %s', (url) => {
		expect(validateUrl(url).ok).toBe(true);
	});
	it.each(['ftp://example.com/', 'file:///etc/passwd', 'gopher://example.com/', 'data:text/html,x', 'javascript:alert(1)', 'ws://example.com'])('rechaza el esquema de %s', (url) => {
		expect(validateUrl(url)).toMatchObject({ ok: false, code: 'URL_INVALIDA' });
	});
	it.each(['http://example.com:8080/', 'http://example.com:22/', 'https://example.com:8443/', 'http://example.com:6379/'])('rechaza el puerto de %s', (url) => {
		expect(validateUrl(url)).toMatchObject({ ok: false, code: 'URL_INVALIDA' });
	});
	it.each(['https://user:pass@example.com/', 'https://user@example.com/', 'https://:pass@example.com/', 'https://example.com@10.0.0.1/'])('rechaza las credenciales de %s', (url) => {
		expect(validateUrl(url)).toMatchObject({ ok: false, code: 'URL_INVALIDA' });
	});
	it.each(['', 'no es una url', 'https://', 'https://example.com/\r\nHost: x', 'https://example.com\\@10.0.0.1/', `https://example.com/${'a'.repeat(2000)}`])('rechaza la entrada %j', (url) => {
		expect(validateUrl(url)).toMatchObject({ ok: false, code: 'URL_INVALIDA' });
	});
	it.each([
		'http://localhost/',
		'http://LOCALHOST./',
		'http://a.localhost/',
		'http://nas.local/',
		'http://metadata.google.internal/',
		'http://servidor/',
		'http://router.lan/',
		'http://127.0.0.1/',
		'http://127.1/',
		'http://2130706433/',
		'http://0x7f000001/',
		'http://0177.0.0.1/',
		'http://0/',
		'http://10.0.0.1/',
		'http://169.254.169.254/latest/meta-data/',
		'http://①⑥⑨.254.169.254/',
		'http://[::1]/',
		'http://[::]/',
		'http://[fd00::1]/',
		'http://[fe80::1]/',
		'http://[::ffff:127.0.0.1]/',
		'http://[::ffff:a9fe:a9fe]/',
		'http://[64:ff9b::7f00:1]/',
		'http://[2002:7f00:1::]/',
		'https://headers.rohdev.es/',
		'https://rohdev.es/',
		'https://algo.vercel.app/',
		'https://vercel.com./',
	])('bloquea %s', (url) => {
		expect(validateUrl(url)).toMatchObject({ ok: false, code: 'DESTINO_BLOQUEADO' });
	});
	it('no confunde nombres que solo se parecen', () => {
		expect(validateUrl('https://mirohdev.es/').ok).toBe(true);
		expect(validateUrl('https://localhost.example.com/').ok).toBe(true);
	});
});

describe('isPublicIp', () => {
	it.each(['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111', '2a00:1450:4003:80f::200e'])('%s es pública', (ip) => expect(isPublicIp(ip)).toBe(true));
	it.each([
		'0.0.0.0', '10.0.0.1', '100.64.0.1', '100.100.100.200', '127.0.0.1', '169.254.169.254', '172.16.0.1', '172.31.255.255', '192.0.0.1', '192.0.2.1', '192.168.0.1',
		'198.18.0.1', '198.51.100.1', '203.0.113.1', '224.0.0.1', '240.0.0.1', '255.255.255.255', '168.63.129.16',
		'::', '::1', '::127.0.0.1', '::ffff:127.0.0.1', '::ffff:8.8.8.8', '64:ff9b::1', '100::1', '2001::1', '2001:2::1', '2001:20::1', '2001:db8::1', '2002::1', '3fff::1', 'fc00::1', 'fd00:ec2::254', 'fe80::1', 'fec0::1', 'ff02::1',
		'', 'hola', '1.2.3', 'fe80::1%eth0',
	])('%s no es pública', (ip) => expect(isPublicIp(ip)).toBe(false));
});
