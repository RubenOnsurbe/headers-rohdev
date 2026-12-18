/** Todas las comprobaciones, en el orden en que se muestran. */
import type { ResponseContext } from '../response';
import { cache } from './cache';
import { clickjacking } from './clickjacking';
import { cookies } from './cookies';
import { cors } from './cors';
import { coep, coop, corp } from './cross-origin';
import { csp } from './csp';
import { disclosure } from './disclosure';
import { hsts } from './hsts';
import { nosniff } from './nosniff';
import { obsolete } from './obsolete';
import { permissions } from './permissions';
import { referrer } from './referrer';
import { transport } from './transport';
import type { Check, CheckResult } from './types';

const CHECKS: readonly Check[] = [transport, hsts, csp, nosniff, clickjacking, referrer, permissions, coop, corp, coep, cookies, cors, disclosure, obsolete, cache];

export const runChecks = (ctx: ResponseContext): CheckResult[] => CHECKS.map((check) => check(ctx));
