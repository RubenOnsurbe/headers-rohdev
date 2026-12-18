/**
 * URL escrita por el usuario → URL lista para enviar, o el motivo para no enviarla.
 * Las internas se quedan en el navegador: se ofrece el modo «Pegar cabeceras».
 */
import { validateUrl } from '../../api/_lib/validate-url';

export type UserUrl = { ok: true; url: string } | { ok: false; kind: 'formato' | 'interna' | 'propia'; message: string };

export function readUserUrl(input: string): UserUrl {
	let text = input.trim();
	// Sin esquema se prueba https://. «servidor:8080» no es un esquema: lleva un puerto detrás.
	if (text !== '' && !/^[a-z][a-z0-9+.-]*:(?!\d+(?:[/?#]|$))/i.test(text)) text = `https://${text.replace(/^\/\//, '')}`;
	const check = validateUrl(text);
	if (check.ok) return { ok: true, url: check.url.href };
	return { ok: false, kind: check.kind, message: check.message };
}
