# Despliegue en Vercel

## Antes de publicar

1. **Revisa la función** (`api/fetch-headers.ts` y `api/_lib/`). Hace peticiones a URLs que elige cualquiera: es la parte con más riesgo.
2. Comprueba que la CI está en verde.

## Proyecto

- Framework: Astro. Salida: `dist`. La función de `api/` se detecta sola.
- Versión de Node: 24.x.
- Dominio: `headers.rohdev.es`. La función solo acepta peticiones con ese `Origin`: **en las vistas previas (`*.vercel.app`), el modo URL responde `ORIGEN_NO_PERMITIDO`**. Es intencionado. «Pegar cabeceras» sí funciona.

## Límite de uso en Vercel Firewall

Las reglas de límite no se pueden escribir en `vercel.json`: se crean en el panel.

1. Proyecto → **Firewall** → **Configure** → **New Rule**.
2. Nombre: `Límite de fetch-headers`.
3. Condición: **Request Path** · *Equals* · `/api/fetch-headers`.
4. Acción: **Rate Limit** · *Fixed Window* · ventana de **60 s** · **10** peticiones · clave **IP Address**. Al superarlo: *Too Many Requests (429)*.
5. Guarda y publica los cambios.

El plan Hobby admite una sola regla de límite por proyecto, con una ventana de 10 minutos como máximo (docs de Vercel, consultado el 18/12/2026). Por eso el límite de 100 al día no se puede poner ahí: lo cuenta la propia función en memoria (`api/_lib/rate-limit.ts`). Es aproximado, porque cada instancia lleva su cuenta y empieza de cero al reciclarse. Un límite diario exacto necesitaría un almacén externo.

## Después de publicar

- Analiza `http://example.com` y comprueba que sale la redirección, el TLS y la nota.
- Prueba `http://localtest.me` (apunta a 127.0.0.1): tiene que dar `DESTINO_BLOQUEADO`.
- Haz 11 análisis seguidos: el último tiene que dar `LIMITE_ALCANZADO`.
- En Vercel → Logs, comprueba que solo se ve `resultado=… tiempo=…`.
- Ejecuta `curl -sI https://headers.rohdev.es`, pégalo en la herramienta y comprueba que saca A+.
- En tools.rohdev.es, la tarjeta «Cabeceras de seguridad» tiene que salir como ONLINE. Depende de que `/favicon.svg` lleve `Cross-Origin-Resource-Policy: same-site` (ver `vercel.json`).
