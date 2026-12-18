/**
 * Pestañas accesibles (patrón WAI-ARIA): flechas, Inicio y Fin. Copiado de dns-rohdev.
 * Aquí hay dos grupos (entrada y resultado): cada role="tablist" funciona por separado.
 */
const groups = Array.from(document.querySelectorAll<HTMLElement>('[role="tablist"]')).map((list) => Array.from(list.querySelectorAll<HTMLButtonElement>('[role="tab"][data-panel]')));

export function activateTab(panelId: string, focus = false): boolean {
	const tabs = groups.find((g) => g.some((t) => t.dataset.panel === panelId));
	if (!tabs) return false;
	for (const t of tabs) {
		const selected = t.dataset.panel === panelId;
		t.setAttribute('aria-selected', String(selected));
		t.tabIndex = selected ? 0 : -1;
		const panel = document.getElementById(t.dataset.panel ?? '');
		if (panel) panel.hidden = !selected;
		if (selected && focus) t.focus();
	}
	return true;
}

for (const tabs of groups) {
	tabs.forEach((tab, index) => {
		tab.addEventListener('click', () => activateTab(tab.dataset.panel ?? ''));
		tab.addEventListener('keydown', (event) => {
			let next = -1;
			if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
			else if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
			else if (event.key === 'Home') next = 0;
			else if (event.key === 'End') next = tabs.length - 1;
			if (next >= 0) {
				event.preventDefault();
				activateTab(tabs[next].dataset.panel ?? '', true);
			}
		});
	});
}

// Navegación por la cabecera: #configuracion abre su pestaña y lleva a las pestañas.
function openPanel(id: string): boolean {
	if (!activateTab(id)) return false;
	document.getElementById(id)?.closest('section')?.querySelector('[data-tabs-top]')?.scrollIntoView({ block: 'start' });
	return true;
}
const currentHash = () => window.location.hash.slice(1);
window.addEventListener('hashchange', () => openPanel(currentHash()));
// Si el fragmento ya era ese, no hay hashchange: se atiende el clic directamente.
document.addEventListener('click', (event) => {
	const link = event.target instanceof Element ? event.target.closest('a[href*="#"]') : null;
	if (!(link instanceof HTMLAnchorElement) || link.pathname !== window.location.pathname) return;
	if (link.hash.slice(1) === currentHash() && openPanel(currentHash())) event.preventDefault();
});
if (currentHash()) openPanel(currentHash());
