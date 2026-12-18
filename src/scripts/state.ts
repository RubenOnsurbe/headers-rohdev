/** Análisis en curso, solo en memoria. Nada se guarda en el navegador: al recargar, desaparece. */
import type { AnalysisState } from '../lib/report';

export const state: AnalysisState = { analysis: null, response: null, origin: '' };

export function setState(next: AnalysisState): void {
	Object.assign(state, next);
	document.dispatchEvent(new Event('headers:change'));
}
