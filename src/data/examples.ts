/** Ejemplos ficticios, con dominios de documentación. Sus notas (A+, C y F) están fijadas en los tests. */
export interface Example {
	id: 'buena' | 'normal' | 'sin-proteccion';
	label: string;
	text: string;
}

export const EXAMPLES: readonly Example[] = [
	{
		id: 'buena',
		label: 'Bien configurada',
		text: `HTTP/2 200
date: Fri, 18 Dec 2026 09:00:00 GMT
content-type: text/html; charset=utf-8
server: nginx
strict-transport-security: max-age=63072000; includeSubDomains; preload
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests
x-content-type-options: nosniff
referrer-policy: strict-origin-when-cross-origin
permissions-policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
cross-origin-opener-policy: same-origin
cross-origin-resource-policy: same-origin
cache-control: no-store
set-cookie: __Host-session=ejemplo; Path=/; Secure; HttpOnly; SameSite=Lax`,
	},
	{
		id: 'normal',
		label: 'Normal',
		text: `HTTP/1.1 200 OK
Date: Fri, 18 Dec 2026 09:00:00 GMT
Server: Apache
Content-Type: text/html; charset=UTF-8
Strict-Transport-Security: max-age=31536000; includeSubDomains
Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.example.com; style-src 'self' 'unsafe-inline'; img-src * data:
X-Content-Type-Options: nosniff
X-Frame-Options: SAMEORIGIN
Referrer-Policy: strict-origin-when-cross-origin
X-XSS-Protection: 1; mode=block
Cache-Control: max-age=600
Set-Cookie: idioma=es; Path=/; Max-Age=31536000; Secure; SameSite=Lax`,
	},
	{
		id: 'sin-proteccion',
		label: 'Sin protección',
		text: `HTTP/1.1 200 OK
Date: Fri, 18 Dec 2026 09:00:00 GMT
Server: Apache/2.4.41 (Ubuntu)
X-Powered-By: PHP/7.4.3
Content-Type: text/html; charset=UTF-8
Access-Control-Allow-Origin: *
Access-Control-Allow-Credentials: true
Set-Cookie: PHPSESSID=ejemplo; path=/`,
	},
];
