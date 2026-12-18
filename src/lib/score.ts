/** De las comprobaciones a la nota. Los puntos están en data/scoring.ts. */
import { DANGER_CAP, GRADES, MAX_BASE, type Grade } from '../data/scoring';
import type { CheckResult } from './checks/types';

export interface Score {
	total: number;
	base: number;
	bonus: number;
	penalty: number;
	/** La nota se ha limitado a B por tener algo en PELIGRO. */
	capped: boolean;
	grade: Grade;
	summary: string;
}

export function calculateScore(checks: readonly CheckResult[]): Score {
	const sum = (key: 'points' | 'bonus' | 'penalty') => checks.reduce((n, c) => n + c[key], 0);
	const base = Math.min(sum('points'), MAX_BASE);
	const bonus = sum('bonus');
	const penalty = sum('penalty');
	const raw = Math.max(0, base + bonus - penalty);
	const capped = raw > DANGER_CAP && checks.some((c) => c.status === 'danger');
	const total = capped ? DANGER_CAP : raw;
	const { grade, summary } = GRADES.find((g) => total >= g.min)!;
	return { total, base, bonus, penalty, capped, grade, summary };
}

/** Texto alternativo de la nota. */
export const scoreText = (score: Score) => `Nota ${score.grade}, ${score.total} de ${MAX_BASE} puntos`;
