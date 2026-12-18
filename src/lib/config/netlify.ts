import { plainRemovals, type Plan, type Snippet } from './plan';

export function netlify(plan: Plan): Snippet {
	const content = plan.headers.length === 0 ? '' : ['/*', ...plan.headers.map((h) => `  ${h.name}: ${h.value}`)].join('\n') + '\n';
	const notes = plan.headers.length === 0 ? [] : ['Guarda el archivo _headers en la carpeta que publicas (por ejemplo, public/ o dist/). No se aplica a las respuestas de tus funciones.'];
	if (plainRemovals(plan).length) notes.push(`_headers no puede quitar cabeceras (${plainRemovals(plan).join(', ')}): hazlo en tu aplicación.`);
	return { label: 'Netlify', filename: '_headers', content, notes };
}
