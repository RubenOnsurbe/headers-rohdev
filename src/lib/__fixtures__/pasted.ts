/** Cabeceras pegadas en cada formato. Solo dominios de documentación. */
export const CURL = `HTTP/1.1 200 OK
Server: nginx
Strict-Transport-Security: max-age=31536000
Set-Cookie: a=secreto1; Path=/; Secure
Set-Cookie: b=secreto2; HttpOnly
Vary: Accept
Vary: Origin

`;

export const CURL_REDIRECTS = `HTTP/1.1 301 Moved Permanently
Location: https://www.example.com/
Content-Length: 0

HTTP/2 200 
x-content-type-options: nosniff

`;

export const CURL_VERBOSE = `* Connected to example.com (192.0.2.1) port 443
> GET / HTTP/1.1
> Host: example.com
> Authorization: Bearer secreto3
>
< HTTP/1.1 200 OK
< X-Frame-Options: DENY
<
* Closing connection`;

export const CURL_WITH_BODY = `HTTP/1.1 200 OK
X-Frame-Options: DENY

<style>
color: red
</style>`;

export const CHROME_PAIRS = `:status
200
content-security-policy:
default-src 'self'
x-content-type-options
nosniff
server
cloudflare`;

export const CHROME_RAW = `:authority: example.com
:status: 200
x-frame-options: DENY`;

export const FIREFOX_JSON = JSON.stringify({
	'Encabezados de respuesta (300 B)': { headers: [{ name: 'X-Frame-Options', value: 'DENY' }, { name: 'set-cookie', value: 'c=secreto4; Secure' }] },
	'Encabezados de la petición (300 B)': { headers: [{ name: 'Cookie', value: 'c=secreto4' }] },
});

export const POWERSHELL_7 = `
Key                       Value
---                       -----
Date                      {Fri, 18 Dec 2026 09:00:00 GMT}
Set-Cookie                {a=secreto5; expires=Sat, 19 Dec 2026 09:00:00 GMT; path=/, b=secreto6; Secure}
X-Frame-Options           {DENY}
`;

export const POWERSHELL_5 = `
Key                       Value
---                       -----
Strict-Transport-Security max-age=31536000; includeSubDomains
Content-Security-Policy   default-src 'self'; script-src 'self' https://cdn.exampl...
`;

export const POWERSHELL_LIST = `
Key   : X-Frame-Options
Value : {SAMEORIGIN}

Key   : Referrer-Policy
Value : {no-referrer}
`;

export const SIMPLE = `X-Frame-Options: DENY
Content-Security-Policy: default-src 'self';
  script-src 'self'
Referrer-Policy: no-referrer`;
