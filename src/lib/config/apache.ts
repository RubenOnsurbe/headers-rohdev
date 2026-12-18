import { plainRemovals, removesServer, type Plan, type Snippet } from './plan';

/** En mod_headers, % introduce un formato: se escribe doble. */
const escape = (value: string) => value.replace(/%/g, '%%');

export function apache(plan: Plan): Snippet {
	const lines = ['# .htaccess o dentro del <VirtualHost>', '<IfModule mod_headers.c>'];
	for (const name of plainRemovals(plan)) lines.push(`  Header always unset ${name}`, `  Header unset ${name}`);
	for (const h of plan.headers) {
		// Las que envía la aplicación están en otra tabla: sin este unset saldrían dos veces.
		if (h.replaces) lines.push(`  Header unset ${h.name}`);
		lines.push(`  Header always set ${h.name} "${escape(h.value)}"`);
	}
	lines.push('</IfModule>');
	const notes = ['Activa el módulo con a2enmod headers y comprueba la sintaxis con apachectl configtest.'];
	if (removesServer(plan)) notes.push('Para ocultar la versión en Server, pon ServerTokens Prod y ServerSignature Off en la configuración principal: en .htaccess no funciona ServerTokens.');
	if (plainRemovals(plan).some((n) => n.toLowerCase() === 'x-powered-by')) notes.push('Con PHP, pon además expose_php = Off en php.ini.');
	return { label: 'Apache', filename: 'htaccess.txt', content: `${lines.join('\n')}\n`, notes };
}
