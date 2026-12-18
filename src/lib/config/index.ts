import { apache } from './apache';
import { iis } from './iis';
import { netlify } from './netlify';
import { nginx } from './nginx';
import type { Plan, Snippet } from './plan';
import { vercel } from './vercel';

export type Platform = 'vercel' | 'netlify' | 'nginx' | 'apache' | 'iis';

export const PLATFORMS: readonly { id: Platform; label: string }[] = [
	{ id: 'vercel', label: 'Vercel' },
	{ id: 'netlify', label: 'Netlify' },
	{ id: 'nginx', label: 'Nginx' },
	{ id: 'apache', label: 'Apache' },
	{ id: 'iis', label: 'IIS' },
];

const GENERATORS: Record<Platform, (plan: Plan) => Snippet> = { vercel, netlify, nginx, apache, iis };

export const generate = (platform: Platform, plan: Plan): Snippet => GENERATORS[platform](plan);
