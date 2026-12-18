import type { ResponseContext } from '../response';

export type CheckStatus = 'ok' | 'improvable' | 'missing' | 'danger' | 'info';

export type CheckId =
	| 'transport'
	| 'hsts'
	| 'csp'
	| 'nosniff'
	| 'clickjacking'
	| 'referrer'
	| 'permissions'
	| 'coop'
	| 'corp'
	| 'coep'
	| 'cookies'
	| 'cors'
	| 'disclosure'
	| 'obsolete'
	| 'cache';

export interface CheckResult {
	id: CheckId;
	title: string;
	status: CheckStatus;
	/** Valor encontrado, tal cual; `null` si no está. */
	value: string | null;
	explanation: string;
	recommendation: string | null;
	/** Puntos base conseguidos y máximo posible (0 si la comprobación solo suma extra o resta). */
	points: number;
	max: number;
	bonus: number;
	penalty: number;
	/** Detalle por elemento (cookies, cabeceras…). */
	details: string[];
}

export type Check = (ctx: ResponseContext) => CheckResult;

type Optional = 'points' | 'max' | 'bonus' | 'penalty' | 'details' | 'recommendation';
export const result = (r: Omit<CheckResult, Optional> & Partial<Pick<CheckResult, Optional>>): CheckResult => ({
	points: 0,
	max: 0,
	bonus: 0,
	penalty: 0,
	details: [],
	recommendation: null,
	...r,
});

export const STATUS_LABEL: Record<CheckStatus, string> = {
	ok: 'OK',
	improvable: 'MEJORABLE',
	missing: 'FALTA',
	danger: 'PELIGRO',
	info: 'INFO',
};
