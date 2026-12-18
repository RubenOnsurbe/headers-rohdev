/**
 * Datos estructurados WebApplication (schema.org).
 *
 * Se insertan con JavaScript externo porque la CSP no admite scripts en línea.
 * Google ejecuta JavaScript al indexar, así que los lee igualmente.
 */
export function injectJsonLd(): void {
	const data = {
		'@context': 'https://schema.org',
		'@type': 'WebApplication',
		name: 'Analizador de cabeceras de seguridad HTTP',
		url: 'https://headers.rohdev.es/',
		description:
			'Analiza las cabeceras de seguridad HTTP de una web (CSP, HSTS, cookies y más), les pone una nota de A+ a F, explica cada problema y genera la configuración para Vercel, Netlify, Nginx, Apache e IIS.',
		applicationCategory: 'DeveloperApplication',
		operatingSystem: 'Cualquier navegador moderno',
		inLanguage: 'es',
		isAccessibleForFree: true,
		offers: {
			'@type': 'Offer',
			price: '0',
			priceCurrency: 'EUR',
		},
		author: {
			'@type': 'Person',
			name: 'Ruben Onsurbe',
			url: 'https://rohdev.es',
		},
	};

	const script = document.createElement('script');
	script.type = 'application/ld+json';
	script.textContent = JSON.stringify(data);
	document.head.append(script);
}
