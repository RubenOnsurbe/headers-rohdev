import { plainRemovals, removesServer, type Plan, type Snippet } from './plan';

export function nginx(plan: Plan): Snippet {
	const lines = ['# Dentro del bloque server { } de tu web'];
	const hide = [...plan.headers.filter((h) => h.replaces).map((h) => h.name), ...plainRemovals(plan)];
	if (hide.length) {
		lines.push('', '# Si nginx hace de proxy: no reenvía las que manda la aplicación', ...hide.map((n) => `proxy_hide_header ${n};`));
		if (plainRemovals(plan).length) lines.push('', '# Lo mismo con PHP-FPM', ...plainRemovals(plan).map((n) => `fastcgi_hide_header ${n};`));
	}
	if (removesServer(plan)) lines.push('', '# Oculta la versión en la cabecera Server', 'server_tokens off;');
	if (plan.headers.length) lines.push('', ...plan.headers.map((h) => `add_header ${h.name} "${h.value}" always;`));
	const notes = [
		'Si un bloque location tiene su propio add_header, no hereda estos: repítelos ahí o ponlos en un archivo con include.',
		'Comprueba la sintaxis con nginx -t antes de recargar.',
	];
	if (plan.headers.some((h) => h.replaces)) notes.push('Si alguna ya la añades tú con add_header, borra la línea antigua para que no salga repetida.');
	return { label: 'Nginx', filename: 'security-headers.conf', content: `${lines.join('\n')}\n`, notes };
}
