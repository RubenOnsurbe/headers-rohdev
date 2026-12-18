import { plainRemovals, type Plan, type Snippet } from './plan';

export function vercel(plan: Plan): Snippet {
	const content = plan.headers.length === 0 ? '' : JSON.stringify({ headers: [{ source: '/(.*)', headers: plan.headers.map((h) => ({ key: h.name, value: h.value })) }] }, null, 2) + '\n';
	const notes = plan.headers.length === 0 ? [] : ['Si ya tienes un vercel.json, añade solo el bloque headers al tuyo.'];
	if (plainRemovals(plan).length) notes.push(`vercel.json no puede quitar cabeceras (${plainRemovals(plan).join(', ')}): hazlo en tu aplicación. En Next.js, X-Powered-By se quita con poweredByHeader: false.`);
	return { label: 'Vercel', filename: 'vercel.json', content, notes };
}
